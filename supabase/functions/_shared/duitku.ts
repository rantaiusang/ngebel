// Logika Duitku untuk iklan NGEBEL. Tanpa dependensi Deno/Supabase agar bisa diuji dengan mock.
// Dokumentasi resmi: https://docs.duitku.com/pop/id/ (Duitku POP: createInvoice) dan https://docs.duitku.com/api/id/ (callback, cek transaksi).
// CATATAN: dokumentasi resmi tidak dapat dibuka saat fungsi ini ditulis; rumus signature di bawah mengikuti dokumentasi Duitku
// yang dikenal, dan WAJIB diverifikasi lewat uji sandbox sebelum dinyatakan siap produksi (lihat docs/NGEBEL-ADS.md).
import { createHash, timingSafeEqual } from "node:crypto";

export interface Env {
  merchantCode: string;
  apiKey: string;
  sandbox: boolean;
  siteUrl: string;
  callbackUrl: string;
  createUrl: string;
  statusUrl: string;
  confirmArgsTemplate: string | null;
}

export function loadEnv(get: (k: string) => string | undefined): Env | null {
  const merchantCode = get("DUITKU_MERCHANT_CODE") ?? "";
  const apiKey = get("DUITKU_API_KEY") ?? "";
  if (!merchantCode || !apiKey) return null;
  const sandbox = (get("DUITKU_ENV") ?? "sandbox").toLowerCase() !== "production";
  const siteUrl = (get("SITE_URL") ?? "https://ngebel.vercel.app").replace(/\/+$/, "");
  const supa = (get("SUPABASE_URL") ?? "").replace(/\/+$/, "");
  return {
    merchantCode,
    apiKey,
    sandbox,
    siteUrl,
    callbackUrl: get("DUITKU_CALLBACK_URL") ?? `${supa}/functions/v1/duitku-callback`,
    // Endpoint dapat ditimpa lewat secret bila dokumentasi/akun Duitku berbeda.
    createUrl: get("DUITKU_CREATE_URL") ??
      (sandbox ? "https://api-sandbox.duitku.com/api/merchant/createInvoice" : "https://api-prod.duitku.com/api/merchant/createInvoice"),
    statusUrl: get("DUITKU_STATUS_URL") ??
      (sandbox ? "https://sandbox.duitku.com/webapi/api/merchant/transactionStatus" : "https://passport.duitku.com/webapi/api/merchant/transactionStatus"),
    confirmArgsTemplate: get("CONFIRM_RPC_ARGS") ?? null,
  };
}

export const md5 = (s: string) => createHash("md5").update(s).digest("hex");
export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(String(a).toLowerCase()), y = Buffer.from(String(b).toLowerCase());
  return x.length === y.length && timingSafeEqual(x, y);
}

// Callback: MD5(merchantCode + amount + merchantOrderId + apiKey)
export const callbackSignature = (code: string, amount: string, orderId: string, key: string) => md5(code + amount + orderId + key);
// Cek transaksi: MD5(merchantCode + merchantOrderId + apiKey)
export const statusSignature = (code: string, orderId: string, key: string) => md5(code + orderId + key);
// POP createInvoice (header): SHA256(merchantCode + timestamp + apiKey)
export const invoiceSignature = (code: string, ts: string, key: string) => sha256(code + ts + key);

const ORDER_RE = /^NGB-([0-9a-f]{32})-([0-9a-z]{4,12})$/;
export const newOrderId = (paymentId: string, now = Date.now()) => `NGB-${paymentId.replace(/-/g, "")}-${now.toString(36)}`;
export function paymentIdFromOrder(orderId: string): string | null {
  const m = ORDER_RE.exec(orderId);
  if (!m) return null;
  const h = m[1];
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (s: unknown): s is string => typeof s === "string" && UUID_RE.test(s);

export interface Payment {
  id: string;
  campaign_id: string;
  amount: number;
  status: string;
  payment_method: string | null;
  gateway_reference: string | null;
}
export interface Db {
  getPayment(id: string): Promise<Payment | null>;
  /** Pemilik tagihan: owner_id usaha dari kampanye pembayaran ini, plus judul kampanye. */
  getOwnership(campaignId: string): Promise<{ owner_id: string | null; title: string | null; status: string | null } | null>;
  setGatewayReference(paymentId: string, ref: string): Promise<boolean>;
  /** Memanggil RPC confirm_gateway_ad_payment (service_role) dengan variasi argumen berurutan. */
  confirm(argSets: Record<string, unknown>[]): Promise<{ ok: boolean; error?: string }>;
}
export type Fetch = (url: string, init?: RequestInit) => Promise<Response>;
export type Log = (event: string, data?: Record<string, unknown>) => void;

export const defaultLog: Log = (event, data) => console.log(JSON.stringify({ fn: "duitku", event, ...data }));

const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...extra } });

/** Susunan argumen untuk RPC konfirmasi. Parameter RPC belum dapat diaudit; CONFIRM_RPC_ARGS (JSON, placeholder
 *  {payment_id}, {order_id}, {amount}, {reference}) menimpa daftar tebakan di bawah. */
export function confirmArgSets(env: Env, v: { paymentId: string; orderId: string; amount: number; reference: string | null }) {
  if (env.confirmArgsTemplate) {
    const filled = env.confirmArgsTemplate
      .replaceAll("{payment_id}", v.paymentId).replaceAll("{order_id}", v.orderId)
      .replaceAll("{reference}", v.reference ?? "").replaceAll('"{amount}"', String(v.amount)).replaceAll("{amount}", String(v.amount));
    return [JSON.parse(filled) as Record<string, unknown>];
  }
  return [
    { p_payment_id: v.paymentId, p_gateway_reference: v.orderId },
    { p_payment_id: v.paymentId },
    { p_gateway_reference: v.orderId },
    { p_payment: v.paymentId },
    { p_payment_id: v.paymentId, p_gateway_reference: v.orderId, p_amount: v.amount },
  ];
}

/** Cek status transaksi langsung ke Duitku (server ke server). */
export async function checkStatus(env: Env, f: Fetch, orderId: string) {
  const res = await f(env.statusUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      merchantCode: env.merchantCode,
      merchantOrderId: orderId,
      signature: statusSignature(env.merchantCode, orderId, env.apiKey),
    }),
  });
  const text = await res.text();
  let data: Record<string, unknown> = {};
  try { data = JSON.parse(text); } catch { /* bukan JSON */ }
  return { httpOk: res.ok, data };
}

// ---------------------------------------------------------------------------------------------
// POST duitku-create-payment  { payment_id }   (membutuhkan JWT pengguna; userId diverifikasi pemanggil)
// ---------------------------------------------------------------------------------------------
export async function handleCreate(
  req: { paymentId: unknown; userId: string | null; email: string | null },
  deps: { env: Env | null; db: Db; fetch: Fetch; log?: Log; now?: () => number },
  cors: Record<string, string> = {},
): Promise<Response> {
  const log = deps.log ?? defaultLog;
  const J = (b: unknown, s = 200) => json(b, s, cors);
  if (!deps.env) { log("not_configured"); return J({ error: "Pembayaran online belum dikonfigurasi. Hubungi admin NGEBEL." }, 503); }
  if (!req.userId) return J({ error: "Sesi login tidak valid." }, 401);
  if (!isUuid(req.paymentId)) return J({ error: "ID pembayaran tidak valid." }, 400);
  const env = deps.env;

  const pay = await deps.db.getPayment(req.paymentId);
  const own = pay ? await deps.db.getOwnership(pay.campaign_id) : null;
  // Tagihan orang lain dan tagihan yang tidak ada diberi jawaban sama agar ID tidak bisa ditebak.
  if (!pay || !own || own.owner_id !== req.userId) { log("create_denied", { paymentId: req.paymentId }); return J({ error: "Tagihan tidak ditemukan." }, 404); }
  if (pay.payment_method !== "gateway") return J({ error: "Tagihan ini bukan pembayaran online." }, 409);
  if (pay.status === "paid") return J({ error: "Tagihan sudah lunas.", status: "paid" }, 409);
  if (pay.status !== "pending") return J({ error: "Tagihan tidak dapat dibayar (status: " + pay.status + ")." }, 409);
  if (own.status === "rejected" || own.status === "expired") return J({ error: "Kampanye sudah ditolak atau kedaluwarsa." }, 409);
  const amount = Number(pay.amount);
  if (!Number.isInteger(amount) || amount <= 0) return J({ error: "Nominal tagihan tidak valid." }, 409);

  // Cegah pembayaran ganda: bila transaksi sebelumnya ternyata sudah lunas di Duitku, jangan buat yang baru.
  if (pay.gateway_reference && paymentIdFromOrder(pay.gateway_reference) === pay.id) {
    try {
      const prev = await checkStatus(env, deps.fetch, pay.gateway_reference);
      if (String(prev.data.statusCode) === "00" && Number(prev.data.amount) === amount) {
        log("create_already_paid_upstream", { paymentId: pay.id });
        return J({ error: "Pembayaran sebelumnya sudah diterima Duitku dan sedang diproses. Muat ulang beberapa saat lagi.", status: "processing" }, 409);
      }
    } catch (e) { log("create_prevcheck_failed", { message: String((e as Error).message) }); }
  }

  const orderId = newOrderId(pay.id, (deps.now ?? Date.now)());
  const ts = String((deps.now ?? Date.now)());
  const title = String(own.title ?? "Iklan").replace(/[^\p{L}\p{N} .,\-]/gu, "").slice(0, 120);
  const body = {
    paymentAmount: amount, // dari database, bukan dari browser
    merchantOrderId: orderId,
    productDetails: `Iklan NGEBEL: ${title}`,
    email: req.email ?? "noreply@ngebel.vercel.app",
    customerVaName: "NGEBEL Ads",
    callbackUrl: env.callbackUrl,
    returnUrl: `${env.siteUrl}/portal-mitra.html?tab=bayar`,
    expiryPeriod: 60,
  };

  let res: Response, text: string;
  try {
    res = await deps.fetch(env.createUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-duitku-signature": invoiceSignature(env.merchantCode, ts, env.apiKey),
        "x-duitku-timestamp": ts,
        "x-duitku-merchantcode": env.merchantCode,
      },
      body: JSON.stringify(body),
    });
    text = await res.text();
  } catch (e) { log("create_network_error", { message: String((e as Error).message) }); return J({ error: "Duitku tidak dapat dihubungi. Coba lagi." }, 502); }

  let data: Record<string, unknown> = {};
  try { data = JSON.parse(text); } catch { /* bukan JSON */ }
  const url = typeof data.paymentUrl === "string" ? data.paymentUrl : "";
  if (!res.ok || !/^https:\/\//i.test(url)) {
    // Isi respons Duitku tidak mengandung secret kita, tetapi hanya pesan statusnya yang dicatat.
    log("create_failed", { http: res.status, statusCode: data.statusCode ?? null, statusMessage: data.statusMessage ?? data.Message ?? null });
    return J({ error: "Duitku menolak pembuatan transaksi. Coba lagi atau hubungi admin." }, 502);
  }

  const saved = await deps.db.setGatewayReference(pay.id, orderId);
  if (!saved) log("create_reference_not_saved", { paymentId: pay.id }); // callback tetap bisa menemukan tagihan dari order ID
  log("create_ok", { paymentId: pay.id, orderId });
  return J({ paymentUrl: url, reference: data.reference ?? null, orderId });
}

// ---------------------------------------------------------------------------------------------
// POST duitku-callback  (publik; tanpa JWT; keabsahan dibuktikan signature + cek ulang ke Duitku)
// ---------------------------------------------------------------------------------------------
export async function handleCallback(
  fields: Record<string, string>,
  deps: { env: Env | null; db: Db; fetch: Fetch; log?: Log },
): Promise<Response> {
  const log = deps.log ?? defaultLog;
  if (!deps.env) { log("not_configured"); return json({ error: "not configured" }, 503); }
  const env = deps.env;

  const code = fields.merchantCode ?? "", amountRaw = fields.amount ?? "", orderId = fields.merchantOrderId ?? "";
  const resultCode = fields.resultCode ?? "", signature = fields.signature ?? "", reference = fields.reference ?? null;

  if (!code || !amountRaw || !orderId || !signature) { log("callback_missing_fields"); return json({ error: "bad request" }, 400); }
  if (code !== env.merchantCode) { log("callback_bad_merchant"); return json({ error: "bad request" }, 400); }
  if (!safeEqual(signature, callbackSignature(code, amountRaw, orderId, env.apiKey))) { log("callback_bad_signature", { orderId }); return json({ error: "bad signature" }, 400); }

  const paymentId = paymentIdFromOrder(orderId);
  if (!paymentId) { log("callback_bad_order_id", { orderId }); return json({ error: "bad order" }, 400); }

  const pay = await deps.db.getPayment(paymentId);
  if (!pay) { log("callback_unknown_payment", { orderId }); return json({ error: "unknown payment" }, 404); }

  // Idempotent: callback berulang untuk tagihan yang sudah lunas cukup dijawab OK.
  if (pay.status === "paid") { log("callback_duplicate", { paymentId }); return json({ status: "already_paid" }); }

  const amount = Number(amountRaw);
  if (!Number.isFinite(amount) || amount !== Number(pay.amount)) {
    log("callback_amount_mismatch", { paymentId, expected: Number(pay.amount), got: amountRaw });
    return json({ error: "amount mismatch" }, 400);
  }
  if (pay.payment_method !== "gateway" || pay.status !== "pending") { log("callback_bad_state", { paymentId, status: pay.status, method: pay.payment_method }); return json({ error: "invalid state" }, 409); }

  if (resultCode !== "00") { log("callback_not_success", { paymentId, resultCode }); return json({ status: "ignored", resultCode }); }

  // Verifikasi ulang langsung ke Duitku: status sukses, order ID dan nominal sama.
  let st: Awaited<ReturnType<typeof checkStatus>>;
  try { st = await checkStatus(env, deps.fetch, orderId); }
  catch (e) { log("callback_status_error", { message: String((e as Error).message) }); return json({ error: "status check failed" }, 502); }
  if (!st.httpOk) { log("callback_status_http", { paymentId }); return json({ error: "status check failed" }, 502); }
  const sd = st.data;
  if (String(sd.statusCode) !== "00" || Number(sd.amount) !== amount || (sd.merchantOrderId !== undefined && sd.merchantOrderId !== orderId)) {
    log("callback_status_mismatch", { paymentId, statusCode: sd.statusCode ?? null });
    return json({ error: "not confirmed by duitku" }, 400);
  }

  // Jadikan order ID yang benar-benar dibayar sebagai gateway_reference sebelum konfirmasi.
  if (pay.gateway_reference !== orderId) await deps.db.setGatewayReference(pay.id, orderId);

  const r = await deps.db.confirm(confirmArgSets(env, { paymentId: pay.id, orderId, amount, reference }));
  const after = await deps.db.getPayment(pay.id); // callback paralel bisa menang lebih dulu: anggap sukses bila sudah paid
  if (after && after.status === "paid") { log("callback_confirmed", { paymentId }); return json({ status: "paid" }); }
  log("callback_confirm_failed", { paymentId, error: r.error ?? "payment still not paid" });
  return json({ error: "confirm failed" }, 500); // Duitku akan mengirim ulang
}
