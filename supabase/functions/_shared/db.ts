// Implementasi Db memakai service_role. HANYA dipakai di Edge Function (server), tidak pernah di browser.
import { createClient } from "jsr:@supabase/supabase-js@2";
import type { Db, Payment } from "./duitku.ts";

export function serviceDb(url: string, serviceKey: string): Db {
  const sb = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  return {
    async getPayment(id) {
      const { data, error } = await sb.from("ad_payments")
        .select("id,campaign_id,amount,status,payment_method,gateway_reference").eq("id", id).maybeSingle();
      if (error) throw new Error("db: " + error.message);
      return (data as Payment | null) ?? null;
    },
    async getOwnership(campaignId) {
      const { data: c, error } = await sb.from("ad_campaigns").select("business_id,title,status").eq("id", campaignId).maybeSingle();
      if (error) throw new Error("db: " + error.message);
      if (!c) return null;
      const { data: b, error: e2 } = await sb.from("business_profiles").select("owner_id").eq("id", c.business_id).maybeSingle();
      if (e2) throw new Error("db: " + e2.message);
      return { owner_id: b?.owner_id ?? null, title: c.title ?? null, status: c.status ?? null };
    },
    async setGatewayReference(paymentId, ref) {
      const { data, error } = await sb.from("ad_payments").update({ gateway_reference: ref })
        .eq("id", paymentId).in("status", ["pending", "awaiting_payment"]).select("id");
      return !error && !!data && data.length > 0;
    },
    async confirm(argSets) {
      let last = "";
      for (const args of argSets) {
        const { error } = await sb.rpc("confirm_gateway_ad_payment", args);
        if (!error) return { ok: true };
        last = `${error.code ?? ""} ${error.message}`.trim();
        // Hanya "fungsi dengan parameter ini tidak ada" yang memicu percobaan berikutnya.
        if (error.code !== "PGRST202" && error.code !== "42883") return { ok: false, error: last };
      }
      return { ok: false, error: last };
    },
  };
}
