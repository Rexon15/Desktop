import { authenticatedUser, consumeRateLimit, corsHeaders, jsonResponse, serviceHeaders } from "../_shared/http.ts";

const encoder = new TextEncoder();

function base64Url(bytes: Uint8Array) {
  let binary = "";
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

async function signToken(apiKey: string, apiSecret: string, payload: object) {
  const header = base64Url(encoder.encode(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const claims = base64Url(encoder.encode(JSON.stringify(payload)));
  const signingInput = `${header}.${claims}`;
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(apiSecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(signingInput)));
  return `${signingInput}.${base64Url(signature)}`;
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
    if (!user?.id) return jsonResponse({ error: "Sign in to join a scheduled lesson." }, 401, cors);
    if (!await consumeRateLimit(request, `livekit:${user.id}`, 10, 60)) {
      return jsonResponse({ error: "Too many token requests. Please wait a moment and try again." }, 429, cors);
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
    const sessionId = typeof body.session_id === "string" ? body.session_id : "";
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(sessionId)) {
      return jsonResponse({ error: "A valid session is required." }, 400, cors);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const membershipResponse = await fetch(
      `${supabaseUrl}/rest/v1/session_participants?select=session_id,participant_role&session_id=eq.${sessionId}&user_id=eq.${user.id}&limit=1`,
      { headers: serviceHeaders() }
    );
    if (!membershipResponse.ok) throw new Error("Could not verify session membership.");
    const [membership] = await membershipResponse.json();
    if (!membership) return jsonResponse({ error: "You aren’t a participant in this lesson." }, 403, cors);

    const sessionResponse = await fetch(
      `${supabaseUrl}/rest/v1/sessions?select=id,livekit_room,status,scheduled_start&id=eq.${sessionId}&limit=1`,
      { headers: serviceHeaders() }
    );
    if (!sessionResponse.ok) throw new Error("Could not load the lesson session.");
    const [session] = await sessionResponse.json();
    if (!session || !["scheduled", "live"].includes(session.status)) {
      return jsonResponse({ error: "This lesson is not available to join." }, 409, cors);
    }
    if (session.scheduled_start && Date.now() < Date.parse(session.scheduled_start) - 30 * 60 * 1000) {
      return jsonResponse({ error: "You can join up to 30 minutes before the lesson." }, 409, cors);
    }

    const livekitUrl = Deno.env.get("LIVEKIT_URL");
    const apiKey = Deno.env.get("LIVEKIT_API_KEY");
    const apiSecret = Deno.env.get("LIVEKIT_API_SECRET");
    if (!livekitUrl || !apiKey || !apiSecret) throw new Error("LiveKit is not configured.");

    const now = Math.floor(Date.now() / 1000);
    const token = await signToken(apiKey, apiSecret, {
      iss: apiKey,
      sub: user.id,
      name: String(user.user_metadata?.name || "Lesson participant").slice(0, 100),
      nbf: now - 5,
      exp: now + 10 * 60,
      video: {
        roomJoin: true,
        room: session.livekit_room,
        canPublish: true,
        canSubscribe: true,
        canPublishData: true
      }
    });

    return jsonResponse({ url: livekitUrl, token, expiresAt: now + 600 }, 200, cors);
  } catch (error) {
    console.error("LiveKit token request failed", error instanceof Error ? error.message : String(error));
    return jsonResponse({ error: "Could not prepare access to this lesson." }, 503, cors);
  }
});
