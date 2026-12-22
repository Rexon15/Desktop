import { consumeRateLimit, corsHeaders, jsonResponse, serviceHeaders } from "../_shared/http.ts";

const allowedCountries = new Set(["UK", "USA", "Canada", "Australia", "India", "New Zealand"]);
const allowedSubjects = new Set([
  "Maths", "English", "Science", "Physics", "Chemistry", "Biology",
  "Computer Science", "Public Speaking"
]);
const allowedLevels = new Set([
  "Primary", "Lower secondary", "GCSE", "A-Level", "US high school", "IB", "Other"
]);

function cleanText(value: unknown, maxLength: number) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function validTimezone(value: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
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
    const rawBody = await request.text();
    if (new TextEncoder().encode(rawBody).length > 16_384) {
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
    if (cleanText(body.website, 200)) {
      return jsonResponse({ error: "Request rejected." }, 400, cors);
    }

    const contactName = cleanText(body.contact_name, 100);
    const email = cleanText(body.email, 254).toLowerCase();
    const phone = cleanText(body.phone, 32);
    const country = cleanText(body.country, 40);
    const studentName = cleanText(body.student_name, 100);
    const subject = cleanText(body.subject, 40);
    const level = cleanText(body.level, 40);
    const examBoard = cleanText(body.exam_board, 60);
    const referralCode = cleanText(body.referral_code, 64);
    const timezone = cleanText(body.timezone, 80);
    const idempotencyKey = cleanText(request.headers.get("idempotency-key"), 80);

    if (contactName.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonResponse({ error: "Enter a valid contact name and email address." }, 400, cors);
    }
    if (!/^\+?[\d\s().-]{7,32}$/.test(phone) || !allowedCountries.has(country)) {
      return jsonResponse({ error: "Enter a valid phone number and choose a supported country." }, 400, cors);
    }
    if (!allowedSubjects.has(subject) || !allowedLevels.has(level) || !validTimezone(timezone)) {
      return jsonResponse({ error: "Choose a valid subject, level, and timezone." }, 400, cors);
    }
    if (body.contact_consent !== true || !/^[a-zA-Z0-9_-]{16,80}$/.test(idempotencyKey)) {
      return jsonResponse({ error: "Contact consent and a valid request token are required." }, 400, cors);
    }

    if (!await consumeRateLimit(request, "booking", 5, 3600)) {
      return jsonResponse({ error: "Too many requests. Please try again later." }, 429, cors);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    if (!supabaseUrl) throw new Error("Server database configuration is missing.");

    const insertResponse = await fetch(`${supabaseUrl}/rest/v1/bookings`, {
      method: "POST",
      headers: {
        ...serviceHeaders("return=representation"),
        "Idempotency-Key": idempotencyKey
      },
      body: JSON.stringify({
        contact_name: contactName,
        contact_email: email,
        contact_phone: phone,
        contact_consent: true,
        consent_recorded_at: new Date().toISOString(),
        student_name: studentName || null,
        country,
        timezone,
        subject,
        level,
        exam_board: examBoard || null,
        referral_code: referralCode || null,
        idempotency_key: idempotencyKey
      })
    });

    if (insertResponse.ok) {
      const [booking] = await insertResponse.json();
      return jsonResponse({ bookingId: booking.id, received: true }, 201, cors);
    }

    if (insertResponse.status === 409) {
      const duplicateResponse = await fetch(
        `${supabaseUrl}/rest/v1/bookings?idempotency_key=eq.${encodeURIComponent(idempotencyKey)}&select=id&limit=1`,
        { headers: serviceHeaders() }
      );
      if (duplicateResponse.ok) {
        const [booking] = await duplicateResponse.json();
        if (booking?.id) return jsonResponse({ bookingId: booking.id, received: true }, 200, cors);
      }
    }

    console.error("Booking insert failed", insertResponse.status);
    return jsonResponse({ error: "We couldn’t save your request. Please try again." }, 502, cors);
  } catch (error) {
    console.error("Booking request failed", error instanceof Error ? error.message : String(error));
    return jsonResponse({ error: "The booking service is temporarily unavailable." }, 503, cors);
  }
});
