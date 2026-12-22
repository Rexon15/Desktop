export const SUPABASE_URL = "https://jnahvzwfugspjxeibrtd.supabase.co";
export const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_Gsi9Ij38-7aiqySUGZLPLw_PBAoL8xB";
export const SUPABASE_FUNCTIONS_URL = `${SUPABASE_URL}/functions/v1`;

let client;

export function getSupabaseClient() {
  if (!client && window.supabase?.createClient) {
    client = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
  }
  return client || null;
}

export function supabaseHeaders() {
  return {
    apikey: SUPABASE_PUBLISHABLE_KEY,
    Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
    "Content-Type": "application/json"
  };
}

