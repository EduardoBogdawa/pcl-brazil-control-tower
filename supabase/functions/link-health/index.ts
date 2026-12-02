import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const MIN_INTERVAL_MS = 20 * 3600 * 1000;
const MAX_URLS = 400;
const CONCURRENCY = 12;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

// Panel URLs are editable by any visitor, so internal and metadata addresses are never fetched.
function isPublicHttpUrl(raw: string): URL | null {
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  if (u.port && u.port !== "80" && u.port !== "443") return null;
  const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!h.includes(".") || h === "localhost" || /\.(local|internal|localhost|lan|corp|home)$/.test(h)) return null;
  if (h.includes(":")) return null;
  const ip = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (ip) {
    const [a, b] = [Number(ip[1]), Number(ip[2])];
    if (a === 10 || a === 127 || a === 0 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127)) return null;
  }
  return u;
}

async function probe(url: URL): Promise<{ status: number | null; state: "ok" | "down" | "unreachable" }> {
  try {
    // Redirects are not followed: a redirect (usually to a login page) already proves the site is up.
    const res = await fetch(url, { method: "GET", redirect: "manual", signal: AbortSignal.timeout(8000), headers: { "User-Agent": "PCL-ControlTower-LinkCheck/1.0" } });
    await res.body?.cancel();
    const s = res.status;
    return { status: s, state: s === 404 || s === 410 || s >= 500 ? "down" : "ok" };
  } catch {
    return { status: null, state: "unreachable" };
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });
  try {
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const { data: last, error: lastErr } = await db.from("ct_link_health").select("checked_at").order("checked_at", { ascending: false }).limit(1).maybeSingle();
    if (lastErr) throw lastErr;
    if (last && Date.now() - Date.parse(last.checked_at) < MIN_INTERVAL_MS) return json({ skipped: true, lastRun: last.checked_at });

    const { data: panels, error } = await db.from("ct_panels").select("data").is("deleted_at", null);
    if (error) throw error;
    const urls = new Set<string>();
    for (const p of panels ?? []) {
      const d = (p.data ?? {}) as { url?: unknown; links?: { url?: unknown }[] };
      if (typeof d.url === "string" && d.url) urls.add(d.url.trim());
      if (Array.isArray(d.links)) d.links.forEach((l) => { if (l && typeof l.url === "string" && l.url) urls.add(l.url.trim()); });
    }
    const targets = [...urls].map((raw) => ({ raw, u: isPublicHttpUrl(raw) })).filter((t) => t.u && t.raw.length <= 2000).slice(0, MAX_URLS);

    const { data: prevRows } = await db.from("ct_link_health").select("url, ever_ok");
    const everOk = new Map((prevRows ?? []).map((r) => [r.url, r.ever_ok]));

    const checkedAt = new Date().toISOString();
    const results: { url: string; status: number | null; state: string; ever_ok: boolean; checked_at: string }[] = [];
    let next = 0;
    await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
      while (next < targets.length) {
        const t = targets[next++];
        const r = await probe(t.u!);
        results.push({ url: t.raw, status: r.status, state: r.state, ever_ok: Boolean(everOk.get(t.raw)) || r.state === "ok", checked_at: checkedAt });
      }
    }));

    if (results.length) {
      const { error: upErr } = await db.from("ct_link_health").upsert(results, { onConflict: "url" });
      if (upErr) throw upErr;
    }
    return json({ checked: results.length, down: results.filter((r) => r.state === "down").length, lastRun: checkedAt });
  } catch (err) {
    console.error("link-health failed", err);
    return json({ error: "Não foi possível verificar os links agora." }, 500);
  }
});
