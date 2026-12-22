// Edge Function: duitku-create-payment
// Dipanggil dari portal-mitra.html (supabase.functions.invoke) dengan JWT pengguna. Body: { "payment_id": "<uuid ad_payments>" }.
// Nominal diambil dari database; pemilik tagihan diperiksa; hasil: { paymentUrl }.
// Deploy: supabase functions deploy duitku-create-payment   (verify_jwt tetap aktif)
import { createClient } from "jsr:@supabase/supabase-js@2";
import { serviceDb } from "../_shared/db.ts";
import { handleCreate, loadEnv } from "../_shared/duitku.ts";

const env = loadEnv((k) => Deno.env.get(k));
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const ANON = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

function corsHeaders(origin: string | null) {
  const site = env?.siteUrl ?? "https://ngebel.vercel.app";
  const allow = origin && (origin === site || /^http:\/\/localhost(:\d+)?$/.test(origin)) ? origin : site;
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

Deno.serve(async (req) => {
  const cors = corsHeaders(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return new Response(JSON.stringify({ error: "method not allowed" }), { status: 405, headers: { ...cors, "Content-Type": "application/json" } });

  let paymentId: unknown = null;
  try { paymentId = (await req.json())?.payment_id; } catch { /* body kosong */ }

  // Identitas pengguna dari JWT (diverifikasi Supabase Auth), bukan dari body.
  let userId: string | null = null, email: string | null = null;
  const auth = req.headers.get("Authorization") ?? "";
  if (auth.startsWith("Bearer ")) {
    const userClient = createClient(SUPABASE_URL, ANON, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
    const { data } = await userClient.auth.getUser(auth.slice(7));
    userId = data?.user?.id ?? null;
    email = data?.user?.email ?? null;
  }

  try {
    return await handleCreate({ paymentId, userId, email }, { env, db: serviceDb(SUPABASE_URL, SERVICE), fetch: (u, i) => fetch(u, i) }, cors);
  } catch (e) {
    console.log(JSON.stringify({ fn: "duitku", event: "create_exception", message: String((e as Error).message) }));
    return new Response(JSON.stringify({ error: "Terjadi kesalahan server." }), { status: 500, headers: { ...cors, "Content-Type": "application/json" } });
  }
});
