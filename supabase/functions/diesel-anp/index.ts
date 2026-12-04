import * as XLSX from "npm:xlsx@0.18.5";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const HOST = "www.gov.br";
const LISTING = `https://${HOST}/anp/pt-br/assuntos/precos-e-defesa-da-concorrencia/precos/levantamento-de-precos-de-combustiveis-ultimas-semanas-pesquisadas`;
const PRODUCTS: Record<string, string> = { "OLEO DIESEL S10": "S10", "OLEO DIESEL": "S500" };
const STATES: Record<string, string> = { "RIO DE JANEIRO": "RJ", "SAO PAULO": "SP" };

type Row = { scope: string; product: string; price: number; stations: number };
type Week = { start: string; end: string; rows: Row[] };

// gov.br answers 404 to requests that do not look like a browser.
const BROWSER = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
  "Accept": "text/html,application/xhtml+xml,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,*/*",
  "Accept-Language": "pt-BR,pt;q=0.9",
};

const norm = (v: unknown) => String(v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/\s+/g, " ").trim();

function isoOf(v: unknown): string {
  if (v instanceof Date && !isNaN(v.getTime())) return v.toISOString().slice(0, 10);
  const m = String(v ?? "").match(/(\d{2})\/(\d{2})\/(\d{4})/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : "";
}

// The weekly files have been published under a few naming styles, so links are found on the listing page instead of built by rule.
async function weeklyFiles(): Promise<string[]> {
  const res = await fetch(LISTING, { signal: AbortSignal.timeout(15000), headers: BROWSER });
  if (!res.ok) throw new Error(`listing ${res.status}`);
  const html = await res.text();
  const seen = new Map<string, string>();
  for (const m of html.matchAll(/href="([^"]*resumo[_-]semanal[_-]lpc[^"]*?\.xlsx)(?:\/view)?"/gi)) {
    const url = new URL(m[1], LISTING);
    if (url.hostname !== HOST || url.protocol !== "https:") continue;
    const d = url.pathname.match(/(\d{4})[-_.](\d{2})[-_.](\d{2})/);
    if (d) seen.set(url.href, `${d[1]}-${d[2]}-${d[3]}`);
  }
  return [...seen.entries()].sort((a, b) => b[1].localeCompare(a[1])).map(([href]) => href);
}

function sheetRows(wb: XLSX.WorkBook, name: string, scopeOf: (r: unknown[], col: Record<string, number>) => string) {
  const ws = wb.Sheets[wb.SheetNames.find((n) => norm(n) === name) ?? ""];
  if (!ws) return { rows: [] as Row[], start: "", end: "" };
  const grid = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true });
  const h = grid.findIndex((r) => Array.isArray(r) && r.some((c) => norm(c) === "PRODUTO"));
  if (h < 0) return { rows: [], start: "", end: "" };
  const col: Record<string, number> = {};
  grid[h].forEach((c, i) => {
    const k = norm(c);
    if (k === "PRODUTO") col.product = i;
    else if (k === "ESTADO" || k === "ESTADOS") col.state = i;
    else if (k === "DATA INICIAL") col.start = i;
    else if (k === "DATA FINAL") col.end = i;
    else if (k.startsWith("PRECO MEDIO REVENDA")) col.price = i;
    else if (k.startsWith("NUMERO DE POSTOS")) col.stations = i;
  });
  const rows: Row[] = [];
  let start = "", end = "";
  grid.slice(h + 1).forEach((r) => {
    const product = PRODUCTS[norm(r[col.product])];
    const price = Number(r[col.price]);
    const scope = scopeOf(r, col);
    if (!product || !scope || !Number.isFinite(price) || price <= 0) return;
    start ||= isoOf(r[col.start]);
    end ||= isoOf(r[col.end]);
    rows.push({ scope, product, price, stations: Number(r[col.stations]) || 0 });
  });
  return { rows, start, end };
}

async function readWeek(href: string): Promise<Week> {
  const res = await fetch(href, { signal: AbortSignal.timeout(20000), headers: BROWSER });
  if (!res.ok) throw new Error(`file ${res.status}`);
  const wb = XLSX.read(new Uint8Array(await res.arrayBuffer()), { type: "array", cellDates: true });
  const br = sheetRows(wb, "BRASIL", () => "BR");
  const uf = sheetRows(wb, "ESTADOS", (r, col) => STATES[norm(r[col.state])] ?? "");
  return { start: br.start || uf.start, end: br.end || uf.end, rows: [...br.rows, ...uf.rows] };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });
  try {
    const files = await weeklyFiles();
    if (!files.length) throw new Error("no weekly files");
    const [current, previous] = await Promise.all([readWeek(files[0]), files[1] ? readWeek(files[1]).catch(() => null) : null]);
    if (!current.rows.length) throw new Error("empty week");
    const items = current.rows.map((r) => {
      const prev = previous?.rows.find((p) => p.scope === r.scope && p.product === r.product)?.price ?? null;
      return { ...r, prev, changePct: prev ? ((r.price - prev) / prev) * 100 : null };
    });
    return new Response(JSON.stringify({ week: { start: current.start, end: current.end }, items, source: LISTING }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("diesel-anp failed", err);
    return new Response(JSON.stringify({ error: "Preço do diesel indisponível no momento." }), {
      status: 502,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
