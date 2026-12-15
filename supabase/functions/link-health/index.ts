import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const RECHECK_MS = 20 * 3600 * 1000;
const MAX_URLS = 400;
const CONCURRENCY = 12;
const BUDGET_MS = 100 * 1000;
const BATCH = 25;
const TIMEOUT_MS = 5000;

type Row = { url: string; status: number | null; state: "ok" | "down" | "unreachable"; ever_ok: boolean; checked_at: string };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

function parseV4(ip: string): number[] | null {
  const m = ip.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return null;
  const p = m.slice(1).map(Number);
  return p.every((n) => n <= 255) ? p : null;
}

function blockedV4([a, b, c]: number[]): boolean {
  return a === 0 || a === 10 || a === 127 || a >= 224
    || (a === 100 && b >= 64 && b <= 127)
    || (a === 169 && b === 254)
    || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && b === 168)
    || (a === 192 && b === 0 && c === 0)
    || (a === 198 && (b === 18 || b === 19));
}

function expandV6(ip: string): number[] | null {
  let s = ip.toLowerCase().split("%")[0];
  const tail = s.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (tail) {
    const v4 = parseV4(tail[1]);
    if (!v4) return null;
    s = s.slice(0, -tail[1].length) + ((v4[0] << 8) | v4[1]).toString(16) + ":" + ((v4[2] << 8) | v4[3]).toString(16);
  }
  const halves = s.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const rest = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const fill = halves.length === 2 ? 8 - head.length - rest.length : 0;
  if (fill < 0) return null;
  const groups = [...head, ...Array(fill).fill("0"), ...rest].map((g) => parseInt(g, 16));
  return groups.length === 8 && groups.every((g) => Number.isInteger(g) && g >= 0 && g <= 0xffff) ? groups : null;
}

function blockedV6(ip: string): boolean {
  const g = expandV6(ip);
  if (!g) return true;
  if (g.every((x) => x === 0)) return true;
  if (g.slice(0, 7).every((x) => x === 0) && g[7] === 1) return true;
  if ((g[0] & 0xfe00) === 0xfc00) return true;
  if ((g[0] & 0xffc0) === 0xfe80) return true;
  if ((g[0] & 0xff00) === 0xff00) return true;
  // IPv4-mapped (::ffff:a.b.c.d) and IPv4-compatible addresses inherit the IPv4 rules.
  if (g.slice(0, 5).every((x) => x === 0) && (g[5] === 0xffff || g[5] === 0)) {
    return blockedV4([g[6] >> 8, g[6] & 0xff, g[7] >> 8, g[7] & 0xff]);
  }
  return false;
}

// Panel URLs are editable by any visitor, so internal and metadata addresses are never fetched.
function isPublicHttpUrl(raw: string): URL | null {
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  if (u.port && u.port !== "80" && u.port !== "443") return null;
  if (u.username || u.password) return null;
  const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!h.includes(".") || h === "localhost" || /\.(local|internal|localhost|lan|corp|home)$/.test(h)) return null;
  if (h.includes(":")) return null;
  const v4 = parseV4(h);
  if (v4 && blockedV4(v4)) return null;
  if (!v4 && /^[\d.]+$/.test(h)) return null;
  return u;
}

const isUnsupported = (e: unknown) =>
  e instanceof TypeError || e instanceof Deno.errors.PermissionDenied || (e instanceof Error && /not ?supported|not implemented/i.test(e.message));

let warned = false;
// Without a DNS API only the literal hostname checks apply; logged so it shows up in the function logs.
function dnsUnsupported(): boolean {
  if (!warned) { warned = true; console.error("link-health: Deno.resolveDns unavailable, DNS-based SSRF check skipped"); }
  return true;
}

// DNS is resolved before fetching so hostnames pointing at private ranges are rejected too.
async function resolvesPublic(host: string): Promise<boolean> {
  const h = host.replace(/^\[|\]$/g, "");
  if (parseV4(h)) return true;
  if (typeof Deno.resolveDns !== "function") return dnsUnsupported();
  const [a, aaaa] = await Promise.allSettled([Deno.resolveDns(h, "A"), Deno.resolveDns(h, "AAAA")]);
  if (a.status === "rejected" && aaaa.status === "rejected" && isUnsupported(a.reason)) return dnsUnsupported();
  const v4 = a.status === "fulfilled" ? a.value : [];
  const v6 = aaaa.status === "fulfilled" ? aaaa.value : [];
  if (!v4.length && !v6.length) return false;
  return v4.every((ip) => { const p = parseV4(ip); return p !== null && !blockedV4(p); }) && v6.every((ip) => !blockedV6(ip));
}

const classify = (s: number): Row["state"] => (s === 404 || s === 410 || s >= 500 ? "down" : "ok");

async function request(url: URL, method: "HEAD" | "GET"): Promise<number> {
  // Redirects are not followed: a redirect (usually to a login page) already proves the site is up.
  const res = await fetch(url, { method, redirect: "manual", signal: AbortSignal.timeout(TIMEOUT_MS), headers: { "User-Agent": "PCL-ControlTower-LinkCheck/1.0" } });
  await res.body?.cancel().catch(() => {});
  return res.status;
}

async function probe(url: URL): Promise<{ status: number | null; state: Row["state"] }> {
  try {
    if (!(await resolvesPublic(url.hostname))) return { status: null, state: "unreachable" };
  } catch {
    return { status: null, state: "unreachable" };
  }
  let head: number | null = null;
  try { head = await request(url, "HEAD"); } catch { head = null; }
  // Some servers mishandle HEAD, so anything but a clean answer is confirmed with GET.
  if (head !== null && head !== 405 && head !== 501 && classify(head) === "ok") return { status: head, state: "ok" };
  try {
    const s = await request(url, "GET");
    return { status: s, state: classify(s) };
  } catch {
    return head !== null ? { status: head, state: classify(head) } : { status: null, state: "unreachable" };
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });
  try {
    const started = Date.now();
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const { data: panels, error } = await db.from("ct_panels").select("data").is("deleted_at", null);
    if (error) throw error;
    const urls = new Set<string>();
    for (const p of panels ?? []) {
      const d = (p.data ?? {}) as { url?: unknown; links?: { url?: unknown }[] };
      if (typeof d.url === "string" && d.url.trim()) urls.add(d.url.trim());
      if (Array.isArray(d.links)) d.links.forEach((l) => { if (l && typeof l.url === "string" && l.url.trim()) urls.add(l.url.trim()); });
    }

    const { data: prevRows, error: prevErr } = await db.from("ct_link_health").select("url, ever_ok, checked_at");
    if (prevErr) throw prevErr;
    const prev = new Map((prevRows ?? []).map((r) => [r.url as string, r as { url: string; ever_ok: boolean; checked_at: string }]));

    const orphans = [...prev.keys()].filter((u) => !urls.has(u));
    for (let i = 0; i < orphans.length; i += 100) {
      const { error: delErr } = await db.from("ct_link_health").delete().in("url", orphans.slice(i, i + 100));
      if (delErr) console.error("link-health cleanup failed", delErr);
    }

    const due = (raw: string) => {
      const p = prev.get(raw);
      return !p || !p.checked_at || Date.now() - Date.parse(p.checked_at) >= RECHECK_MS;
    };
    const targets = [...urls]
      .filter((raw) => raw.length <= 2000 && due(raw))
      .map((raw) => ({ raw, u: isPublicHttpUrl(raw) }))
      .filter((t) => t.u)
      // Never-checked URLs first, then the oldest results.
      .sort((a, b) => (prev.get(a.raw)?.checked_at ?? "").localeCompare(prev.get(b.raw)?.checked_at ?? ""))
      .slice(0, MAX_URLS);

    const lastRun = (prevRows ?? []).reduce<string | null>((m, r) => (!m || r.checked_at > m ? r.checked_at : m), null);
    if (!targets.length) return json({ skipped: true, lastRun, removed: orphans.length });

    let pending: Row[] = [];
    let checked = 0;
    let down = 0;
    let saveErr: unknown = null;
    const flush = async () => {
      if (!pending.length) return;
      const batch = pending;
      pending = [];
      const { error: upErr } = await db.from("ct_link_health").upsert(batch, { onConflict: "url" });
      if (upErr) { saveErr = upErr; console.error("link-health save failed", upErr); }
    };

    let next = 0;
    await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
      while (next < targets.length && Date.now() - started < BUDGET_MS) {
        const t = targets[next++];
        const r = await probe(t.u!);
        pending.push({ url: t.raw, status: r.status, state: r.state, ever_ok: Boolean(prev.get(t.raw)?.ever_ok) || r.state === "ok", checked_at: new Date().toISOString() });
        checked++;
        if (r.state === "down") down++;
        if (pending.length >= BATCH) await flush();
      }
    }));
    await flush();
    if (saveErr && !checked) throw saveErr;

    return json({ checked, down, remaining: targets.length - next, removed: orphans.length, lastRun: new Date().toISOString() });
  } catch (err) {
    console.error("link-health failed", err);
    return json({ error: "Não foi possível verificar os links agora." }, 500);
  }
});
