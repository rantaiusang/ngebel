// Edge Function: duitku-callback  (URL ini diisi sebagai callbackUrl transaksi; Duitku memanggilnya tanpa JWT)
// Deploy WAJIB tanpa verifikasi JWT:  supabase functions deploy duitku-callback --no-verify-jwt
// Keamanan: signature MD5 + merchantCode + nominal dari database + cek ulang status ke Duitku sebelum RPC konfirmasi.
import { serviceDb } from "../_shared/db.ts";
import { handleCallback, loadEnv } from "../_shared/duitku.ts";

const env = loadEnv((k) => Deno.env.get(k));

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response(JSON.stringify({ error: "method not allowed" }), { status: 405, headers: { "Content-Type": "application/json" } });

  // Duitku mengirim application/x-www-form-urlencoded; JSON diterima sebagai cadangan.
  const fields: Record<string, string> = {};
  try {
    const ct = req.headers.get("content-type") ?? "";
    if (ct.includes("application/json")) {
      const j = await req.json();
      for (const [k, v] of Object.entries(j ?? {})) fields[k] = v == null ? "" : String(v);
    } else {
      const params = new URLSearchParams(await req.text());
      params.forEach((v, k) => { fields[k] = v; });
    }
  } catch { return new Response(JSON.stringify({ error: "bad request" }), { status: 400, headers: { "Content-Type": "application/json" } }); }

  try {
    return await handleCallback(fields, {
      env,
      db: serviceDb(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""),
      fetch: (u, i) => fetch(u, i),
    });
  } catch (e) {
    console.log(JSON.stringify({ fn: "duitku", event: "callback_exception", message: String((e as Error).message) }));
    return new Response(JSON.stringify({ error: "server error" }), { status: 500, headers: { "Content-Type": "application/json" } });
  }
});
