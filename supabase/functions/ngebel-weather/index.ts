// Supabase Edge Function: ngebel-weather
// Mengambil cuaca Telaga Ngebel dari Open-Meteo lalu upsert ke public.ngebel_weather_cache
// (location_key = 'telaga-ngebel'). Dipanggil terjadwal (pg_cron), BUKAN dari browser.
// Secret yang dipakai hanya di server: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (otomatis tersedia
// di Edge Functions) dan CRON_SECRET (Anda set sendiri).
import { createClient } from "jsr:@supabase/supabase-js@2";

const LOCATION_KEY = "telaga-ngebel";
const LOCATION_NAME = "Telaga Ngebel, Ponorogo";
const MIN_INTERVAL_MIN = 10; // lewati bila cache lebih baru dari ini (kecuali ?force=1)
const API_URL =
  "https://api.open-meteo.com/v1/forecast?latitude=-7.8114&longitude=111.6261" +
  "&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,wind_direction_10m" +
  "&hourly=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation_probability,precipitation,rain,weather_code,cloud_cover,visibility,wind_speed_10m,wind_direction_10m,wind_gusts_10m,uv_index" +
  "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset,uv_index_max" +
  "&forecast_days=7&past_days=0&timezone=Asia%2FJakarta";
const HOURLY_KEEP = 30; // jam yang disimpan mulai jam berjalan (cadangan bila jadwal cron terlambat)

const DESC: Record<number, string> = {
  0: "Cerah", 1: "Cerah berawan", 2: "Berawan sebagian", 3: "Mendung", 45: "Berkabut", 48: "Kabut beku",
  51: "Gerimis ringan", 53: "Gerimis", 55: "Gerimis lebat", 56: "Gerimis beku", 57: "Gerimis beku lebat",
  61: "Hujan ringan", 63: "Hujan sedang", 65: "Hujan lebat", 66: "Hujan beku", 67: "Hujan beku lebat",
  71: "Salju ringan", 73: "Salju", 75: "Salju lebat", 77: "Butiran salju",
  80: "Hujan lokal ringan", 81: "Hujan lokal", 82: "Hujan lokal lebat", 85: "Hujan salju", 86: "Hujan salju lebat",
  95: "Badai petir", 96: "Badai petir & es", 99: "Badai petir & es lebat",
};

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });
const max = (a: number[]) => (a.length ? Math.max(...a) : null);
const min = (a: number[]) => (a.length ? Math.min(...a) : null);
const ok = (a: (number | null | undefined)[]) => a.filter((v): v is number => typeof v === "number" && isFinite(v));

type Arr = (number | string | null)[];
const nn = (v: unknown) => (typeof v === "number" && isFinite(v) ? v : null);

// Hourly: array-per-indeks Open-Meteo -> array objek, dimulai dari JAM BERJALAN (dicocokkan lewat timestamp).
export function currentHourIndex(times: string[], currentTime: string) {
  const key = String(currentTime).slice(0, 13) + ":00"; // "YYYY-MM-DDTHH:00" (sudah WIB)
  const exact = times.indexOf(key);
  if (exact >= 0) return { i: exact, exact: true };
  const next = times.findIndex((t) => t >= key); // belum ada jam yang sama persis: mulai dari jam berikutnya
  return { i: next < 0 ? times.length : next, exact: false };
}

export function buildHourly(h: Record<string, Arr>, start: number) {
  const t = h.time as string[];
  const g = (k: string, i: number) => nn(h[k]?.[i]);
  return t.slice(start, start + HOURLY_KEEP).map((time, k) => {
    const i = start + k;
    return {
      time, temperature: g("temperature_2m", i), feels_like: g("apparent_temperature", i), humidity: g("relative_humidity_2m", i),
      rain_probability: g("precipitation_probability", i), precipitation: g("precipitation", i), weather_code: g("weather_code", i),
      cloud_cover: g("cloud_cover", i), visibility: g("visibility", i), wind_speed: g("wind_speed_10m", i),
      wind_direction: g("wind_direction_10m", i), wind_gusts: g("wind_gusts_10m", i), uv_index: g("uv_index", i),
    };
  });
}

// Daily: dari blok `daily` Open-Meteo; precipitation_sum & angin maks dihitung dari data per jam.
export function buildDaily(api: any) {
  const d = api.daily, h = api.hourly;
  if (!d?.time?.length) return [];
  return (d.time as string[]).slice(0, 7).map((date, i) => {
    const idx = (h.time as string[]).map((t, k) => (t.slice(0, 10) === date ? k : -1)).filter((k) => k >= 0);
    const vals = (k: string) => idx.map((x) => nn(h[k]?.[x])).filter((v): v is number => v !== null);
    const mx = (a: number[]) => (a.length ? Math.max(...a) : null);
    return {
      date,
      weather_code: nn(d.weather_code?.[i]),
      temp_max: nn(d.temperature_2m_max?.[i]),
      temp_min: nn(d.temperature_2m_min?.[i]),
      rain_probability_max: nn(d.precipitation_probability_max?.[i]),
      sunrise: d.sunrise?.[i] ?? null,
      sunset: d.sunset?.[i] ?? null,
      uv_index_max: nn(d.uv_index_max?.[i]),
      precipitation_sum: vals("precipitation").length ? Math.round(vals("precipitation").reduce((a, b) => a + b, 0) * 10) / 10 : null,
      wind_speed_max: mx(vals("wind_speed_10m")),
      wind_gusts_max: mx(vals("wind_gusts_10m")),
    };
  });
}

export function buildRow(api: any, nowIso: string) {
  const c = api?.current, h = api?.hourly;
  if (!c || typeof c.temperature_2m !== "number" || !h?.time?.length) throw new Error("Respons Open-Meteo tidak lengkap");
  const { i, exact } = currentHourIndex(h.time as string[], c.time);
  const code = nn(c.weather_code);
  const at = (k: string) => (exact ? nn(h[k]?.[i]) : null); // nilai per-jam untuk "saat ini" hanya bila jamnya cocok
  return {
    location_key: LOCATION_KEY,
    location_name: LOCATION_NAME,
    temperature: c.temperature_2m,
    feels_like: nn(c.apparent_temperature),
    humidity: nn(c.relative_humidity_2m),
    wind_speed: nn(c.wind_speed_10m),
    rain_probability: at("precipitation_probability"),
    weather_code: code,
    weather_description: code != null ? (DESC[code] ?? null) : null,
    forecast_data: {
      units: api.current_units ?? null,
      current: {
        time: c.time,
        temperature: nn(c.temperature_2m), feels_like: nn(c.apparent_temperature), humidity: nn(c.relative_humidity_2m),
        precipitation: nn(c.precipitation), weather_code: code, wind_speed: nn(c.wind_speed_10m), wind_direction: nn(c.wind_direction_10m),
        rain_probability: at("precipitation_probability"), wind_gusts: at("wind_gusts_10m"), cloud_cover: at("cloud_cover"),
        visibility: at("visibility"), uv_index: at("uv_index"),
      },
      hourly: buildHourly(h, i),
      daily: buildDaily(api),
    },
    source: "open-meteo",
    fetched_at: nowIso,
    updated_at: nowIso,
  };
}

Deno.serve(async (req) => {
  const secret = Deno.env.get("CRON_SECRET");
  if (!secret || req.headers.get("x-cron-secret") !== secret) return json({ error: "unauthorized" }, 401);

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const force = new URL(req.url).searchParams.get("force") === "1";

  const { data: existing, error: readErr } = await sb.from("ngebel_weather_cache").select("id,fetched_at").eq("location_key", LOCATION_KEY).maybeSingle();
  if (readErr) return json({ error: "read_failed", detail: readErr.message }, 500);
  if (!force && existing?.fetched_at && Date.now() - new Date(existing.fetched_at).getTime() < MIN_INTERVAL_MIN * 60_000)
    return json({ status: "skipped", reason: "cache masih baru" });

  let row;
  try {
    const res = await fetch(API_URL, { signal: AbortSignal.timeout(12_000) });
    if (!res.ok) throw new Error("Open-Meteo HTTP " + res.status);
    row = buildRow(await res.json(), new Date().toISOString());
  } catch (e) {
    // Gagal: cache lama TIDAK ditimpa, sehingga frontend tetap menampilkan data terakhir.
    return json({ status: "error", detail: String(e) }, 502);
  }

  let { error } = await sb.from("ngebel_weather_cache").upsert(row, { onConflict: "location_key" });
  if (error) { // jaga-jaga bila kolom bertipe integer: bulatkan angka lalu coba sekali lagi
    const r = (v: number | null) => (v == null ? v : Math.round(v));
    ({ error } = await sb.from("ngebel_weather_cache").upsert(
      { ...row, temperature: r(row.temperature), feels_like: r(row.feels_like), wind_speed: r(row.wind_speed) }, { onConflict: "location_key" }));
  }
  if (error) return json({ status: "error", detail: error.message }, 500);
  return json({ status: "updated", fetched_at: row.fetched_at, temperature: row.temperature });
});
