import { jsonResponse, serviceHeaders } from "../_shared/http.ts";

const encoder = new TextEncoder();

function toHex(bytes: Uint8Array) {
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function constantTimeEqual(left: string, right: string) {
  if (left.length !== right.length) return false;
  let mismatch = 0;
  for (let index = 0; index < left.length; index += 1) {
    mismatch |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return mismatch === 0;
}

async function verifyStripeSignature(rawBody: string, signatureHeader: string, secret: string) {
  const values = signatureHeader.split(",").map((part) => part.trim().split("=", 2));
  const timestamp = values.find(([key]) => key === "t")?.[1];
  const signatures = values.filter(([key]) => key === "v1").map(([, value]) => value);
  if (!timestamp || !/^\d+$/.test(timestamp) || !signatures.length) return false;
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;

  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const expected = toHex(new Uint8Array(await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(`${timestamp}.${rawBody}`)
  )));
  return signatures.some((signature) => constantTimeEqual(signature, expected));
}

Deno.serve(async (request) => {
  if (request.method !== "POST") return jsonResponse({ error: "Method not allowed." }, 405);
  const webhookSecret = Deno.env.get("STRIPE_WEBHOOK_SECRET");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  if (!webhookSecret || !supabaseUrl) {
    console.error("Stripe webhook is not configured.");
    return jsonResponse({ error: "Webhook is not configured." }, 503);
  }

  try {
    const rawBody = await request.text();
    if (new TextEncoder().encode(rawBody).length > 1_048_576) {
      return jsonResponse({ error: "Request is too large." }, 413);
    }
    const signature = request.headers.get("stripe-signature") || "";
    if (!await verifyStripeSignature(rawBody, signature, webhookSecret)) {
      return jsonResponse({ error: "Invalid webhook signature." }, 400);
    }

    let event;
    try {
      event = JSON.parse(rawBody);
    } catch {
      return jsonResponse({ error: "Webhook body is not valid JSON." }, 400);
    }
    if (!event || typeof event !== "object" || Array.isArray(event)) {
      return jsonResponse({ error: "Webhook body must be a JSON object." }, 400);
    }
    const object = event.data?.object;
    if (!event.id || !event.type || !object) {
      return jsonResponse({ error: "Invalid webhook payload." }, 400);
    }

    let rpc: string | null = null;
    let payload: Record<string, unknown> | null = null;
    if (
      ["checkout.session.completed", "checkout.session.async_payment_succeeded"].includes(event.type)
      && object.payment_status === "paid"
    ) {
      const paymentId = object.metadata?.payment_id;
      const studentId = object.metadata?.student_id;
      const paymentIntentId = typeof object.payment_intent === "string"
        ? object.payment_intent
        : object.payment_intent?.id;
      if (
        !paymentId
        || !object.id
        || object.mode !== "payment"
        || !paymentIntentId
        || !Number.isInteger(object.amount_total)
        || typeof object.currency !== "string"
        || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(studentId || "")
      ) {
        return jsonResponse({ error: "Checkout metadata is incomplete." }, 400);
      }
      rpc = "apply_stripe_checkout";
      payload = {
        stripe_event_id: event.id,
        payment_row_id: paymentId,
        checkout_session_id: object.id,
        payment_intent_id: paymentIntentId,
        paid_minor: object.amount_total,
        paid_currency: object.currency,
        checkout_student_id: studentId
      };
    } else if (event.type === "charge.refunded" && object.amount_refunded > 0) {
      const paymentIntentId = typeof object.payment_intent === "string" ? object.payment_intent : object.payment_intent?.id;
      if (!paymentIntentId) return jsonResponse({ error: "Refund is missing its payment reference." }, 400);
      rpc = "apply_stripe_adjustment";
      payload = {
        stripe_event_id: event.id,
        stripe_event_type: event.type,
        payment_intent_id: paymentIntentId,
        adjustment_minor: object.amount_refunded
      };
    } else if (event.type === "charge.dispute.created") {
      const paymentIntentId = typeof object.payment_intent === "string" ? object.payment_intent : object.payment_intent?.id;
      if (!paymentIntentId) return jsonResponse({ error: "Dispute is missing its payment reference." }, 400);
      rpc = "apply_stripe_adjustment";
      payload = {
        stripe_event_id: event.id,
        stripe_event_type: event.type,
        payment_intent_id: paymentIntentId,
        adjustment_minor: object.amount || 0
      };
    } else {
      return jsonResponse({ received: true }, 200);
    }

    const result = await fetch(`${supabaseUrl}/rest/v1/rpc/${rpc}`, {
      method: "POST",
      headers: serviceHeaders(),
      body: JSON.stringify(payload)
    });
    if (!result.ok) {
      console.error("Stripe event processing failed", event.type, result.status);
      return jsonResponse({ error: "Event processing failed; Stripe may retry." }, 500);
    }
    return jsonResponse({ received: true }, 200);
  } catch (error) {
    console.error("Stripe webhook failed", error instanceof Error ? error.message : String(error));
    return jsonResponse({ error: "Webhook processing failed." }, 500);
  }
});
