import { authenticatedUser, consumeRateLimit, corsHeaders, jsonResponse, serviceHeaders } from "../_shared/http.ts";

function isUuid(value: unknown) {
  return typeof value === "string"
    && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

Deno.serve(async (request) => {
  const cors = corsHeaders(request);
  if (request.method === "OPTIONS") {
    return cors
      ? new Response(null, { status: 204, headers: cors })
      : jsonResponse({ error: "Origin is not allowed." }, 403);
  }
  if (!cors) return jsonResponse({ error: "Origin is not allowed." }, 403);
  if (request.method !== "POST") return jsonResponse({ error: "Method not allowed." }, 405, cors);

  try {
    const user = await authenticatedUser(request);
    if (!user?.id) return jsonResponse({ error: "Sign in before purchasing lesson credits." }, 401, cors);
    if (!await consumeRateLimit(request, `checkout:${user.id}`, 10, 3600)) {
      return jsonResponse({ error: "Too many checkout attempts. Please try again later." }, 429, cors);
    }

    const rawBody = await request.text();
    if (new TextEncoder().encode(rawBody).length > 8_192) {
      return jsonResponse({ error: "Request is too large." }, 413, cors);
    }
    let body;
    try {
      body = JSON.parse(rawBody);
    } catch {
      return jsonResponse({ error: "Request body must be valid JSON." }, 400, cors);
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return jsonResponse({ error: "Request body must be a JSON object." }, 400, cors);
    }
    const packageId = typeof body.package_id === "string" ? body.package_id.trim() : "";
    if (body.student_id !== undefined && !isUuid(body.student_id)) {
      return jsonResponse({ error: "The selected student account is invalid." }, 400, cors);
    }
    const studentId = body.student_id || user.id;
    const idempotencyKey = request.headers.get("idempotency-key") || "";
    if (!packageId || !/^[a-zA-Z0-9_-]{16,80}$/.test(idempotencyKey)) {
      return jsonResponse({ error: "A valid checkout request token is required." }, 400, cors);
    }

    const allowedOrigins = (Deno.env.get("ALLOWED_ORIGINS") || "")
      .split(",").map((value) => value.trim()).filter(Boolean);
    if (typeof body.success_url !== "string" || typeof body.cancel_url !== "string") {
      return jsonResponse({ error: "Checkout return URLs are required." }, 400, cors);
    }
    let successUrl: URL;
    let cancelUrl: URL;
    try {
      successUrl = new URL(body.success_url);
      cancelUrl = new URL(body.cancel_url);
    } catch {
      return jsonResponse({ error: "Checkout return URLs are invalid." }, 400, cors);
    }
    if (!allowedOrigins.includes(successUrl.origin) || !allowedOrigins.includes(cancelUrl.origin)) {
      return jsonResponse({ error: "Checkout return URLs are not allowed." }, 400, cors);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const stripeSecret = Deno.env.get("STRIPE_SECRET_KEY");
    if (!supabaseUrl || !stripeSecret) throw new Error("Checkout service is not configured.");

    if (studentId !== user.id) {
      const guardianResponse = await fetch(
        `${supabaseUrl}/rest/v1/guardian_relationships?select=id&guardian_id=eq.${user.id}&student_id=eq.${studentId}&status=eq.approved&limit=1`,
        { headers: serviceHeaders() }
      );
      if (!guardianResponse.ok) throw new Error("Could not verify the guardian relationship.");
      if (!(await guardianResponse.json()).length) {
        return jsonResponse({ error: "You are not an approved guardian for this student." }, 403, cors);
      }
    }

    const packageResponse = await fetch(
      `${supabaseUrl}/rest/v1/credit_packages?id=eq.${encodeURIComponent(packageId)}&active=eq.true&select=id,name,amount_minor,currency&limit=1`,
      { headers: serviceHeaders() }
    );
    if (!packageResponse.ok) throw new Error("Could not load the selected credit package.");
    const [creditPackage] = await packageResponse.json();
    if (!creditPackage) return jsonResponse({ error: "This lesson package is not available." }, 404, cors);

    const existingResponse = await fetch(
      `${supabaseUrl}/rest/v1/payments?idempotency_key=eq.${encodeURIComponent(idempotencyKey)}&select=id,stripe_checkout_session_id,user_id,student_id,package_id,status&limit=1`,
      { headers: serviceHeaders() }
    );
    if (!existingResponse.ok) throw new Error("Could not check the checkout request.");
    const [existingPayment] = await existingResponse.json();
    if (existingPayment && (
      existingPayment.user_id !== user.id
      || existingPayment.student_id !== studentId
      || existingPayment.package_id !== creditPackage.id
    )) {
      return jsonResponse({ error: "This checkout request token has already been used." }, 409, cors);
    }
    if (existingPayment?.status === "failed") {
      return jsonResponse({ error: "Checkout failed. Start a new checkout request." }, 409, cors);
    }
    if (existingPayment?.stripe_checkout_session_id) {
      const stripeResponse = await fetch(
        `https://api.stripe.com/v1/checkout/sessions/${existingPayment.stripe_checkout_session_id}`,
        { headers: { Authorization: `Bearer ${stripeSecret}` } }
      );
      const existingSession = await stripeResponse.json();
      if (stripeResponse.ok && existingSession.url) {
        return jsonResponse({ url: existingSession.url }, 200, cors);
      }
      return jsonResponse({ error: "This checkout has expired. Start a new checkout." }, 409, cors);
    }

    let payment = existingPayment;
    if (!payment) {
      const paymentResponse = await fetch(`${supabaseUrl}/rest/v1/payments`, {
        method: "POST",
        headers: serviceHeaders("return=representation"),
        body: JSON.stringify({
          user_id: user.id,
          student_id: studentId,
          package_id: creditPackage.id,
          amount_minor: creditPackage.amount_minor,
          currency: creditPackage.currency,
          status: "pending",
          idempotency_key: idempotencyKey
        })
      });
      if (!paymentResponse.ok) throw new Error("Could not create the payment record.");
      [payment] = await paymentResponse.json();
    }

    const form = new URLSearchParams({
      mode: "payment",
      success_url: successUrl.toString(),
      cancel_url: cancelUrl.toString(),
      "line_items[0][price_data][currency]": creditPackage.currency.toLowerCase(),
      "line_items[0][price_data][unit_amount]": String(creditPackage.amount_minor),
      "line_items[0][price_data][product_data][name]": creditPackage.name,
      "line_items[0][quantity]": "1",
      client_reference_id: payment.id,
      "metadata[payment_id]": payment.id,
      "metadata[student_id]": studentId,
      "payment_intent_data[metadata][payment_id]": payment.id
    });
    const stripeResponse = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${stripeSecret}`,
        "Content-Type": "application/x-www-form-urlencoded",
        "Idempotency-Key": idempotencyKey
      },
      body: form
    });
    const stripeSession = await stripeResponse.json();
    if (!stripeResponse.ok || !stripeSession.id || !stripeSession.url) {
      await fetch(`${supabaseUrl}/rest/v1/payments?id=eq.${payment.id}`, {
        method: "PATCH",
        headers: serviceHeaders(),
        body: JSON.stringify({ status: "failed" })
      });
      console.error("Stripe checkout creation failed", stripeResponse.status);
      return jsonResponse({ error: "Checkout could not be started. Please try again." }, 502, cors);
    }

    const updateResponse = await fetch(`${supabaseUrl}/rest/v1/payments?id=eq.${payment.id}`, {
      method: "PATCH",
      headers: serviceHeaders(),
      body: JSON.stringify({ stripe_checkout_session_id: stripeSession.id })
    });
    if (!updateResponse.ok) throw new Error("Could not save the checkout session.");
    return jsonResponse({ url: stripeSession.url }, 200, cors);
  } catch (error) {
    console.error("Checkout request failed", error instanceof Error ? error.message : String(error));
    return jsonResponse({ error: "Checkout is temporarily unavailable." }, 503, cors);
  }
});
