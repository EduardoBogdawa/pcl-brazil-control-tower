const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const CURRENCIES = ["USD", "EUR"];
// The BCB does not publish PTAX for the yuan, so it comes from the ECB reference rate.
const ECB = "https://api.frankfurter.dev/v1/";
const BCB = "https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata/";

interface Quote { cotacaoCompra: number; cotacaoVenda: number; dataHoraCotacao: string; tipoBoletim: string }

const bcbDate = (d: Date) => `${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}-${d.getUTCFullYear()}`;

async function closings(code: string, from: string, to: string) {
  const url = `${BCB}CotacaoMoedaPeriodo(moeda=@moeda,dataInicial=@dataInicial,dataFinalCotacao=@dataFinalCotacao)`
    + `?@moeda='${code}'&@dataInicial='${from}'&@dataFinalCotacao='${to}'&$format=json&$top=200`;
  const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!res.ok) throw new Error(`BCB ${code} ${res.status}`);
  const body = await res.json();
  const rows: Quote[] = Array.isArray(body?.value) ? body.value : [];
  // Only the daily closing bulletin is the official PTAX rate.
  return rows
    .filter((r) => String(r.tipoBoletim).startsWith("Fechamento") && typeof r.cotacaoVenda === "number")
    .sort((a, b) => a.dataHoraCotacao.localeCompare(b.dataHoraCotacao));
}

async function yuan(now: Date) {
  const from = new Date(now.getTime() - 12 * 86400000).toISOString().slice(0, 10);
  const res = await fetch(`${ECB}${from}..?from=CNY&to=BRL`, { signal: AbortSignal.timeout(12000) });
  if (!res.ok) throw new Error(`ECB CNY ${res.status}`);
  const body = await res.json();
  const days = Object.keys(body?.rates ?? {}).sort();
  const rate = (d: string) => Number(body.rates[d]?.BRL);
  const last = days[days.length - 1];
  const prev = days[days.length - 2];
  if (!last || !Number.isFinite(rate(last))) return null;
  return {
    code: "CNY", buy: rate(last), sell: rate(last), date: last, source: "BCE",
    changePct: prev && rate(prev) ? ((rate(last) - rate(prev)) / rate(prev)) * 100 : null,
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });
  try {
    const now = new Date();
    const from = bcbDate(new Date(now.getTime() - 12 * 86400000));
    const to = bcbDate(now);
    const ptax = async (code: string) => {
      const list = await closings(code, from, to);
      const last = list[list.length - 1];
      const prev = list[list.length - 2];
      if (!last) throw new Error(`BCB ${code} sem fechamento`);
      return {
        code,
        source: "PTAX",
        buy: last.cotacaoCompra,
        sell: last.cotacaoVenda,
        date: last.dataHoraCotacao.slice(0, 10),
        changePct: prev ? ((last.cotacaoVenda - prev.cotacaoVenda) / prev.cotacaoVenda) * 100 : null,
      };
    };
    const jobs = [
      ...CURRENCIES.map((code) => ({ code, run: () => ptax(code) })),
      { code: "CNY", run: async () => { const r = await yuan(now); if (!r) throw new Error("ECB CNY sem cotação"); return r; } },
    ];
    const settled = await Promise.allSettled(jobs.map((j) => j.run()));
    const rates: unknown[] = [];
    const failed: string[] = [];
    settled.forEach((r, i) => {
      const ok = r.status === "fulfilled" && Number.isFinite(r.value.sell) && Number.isFinite(r.value.buy);
      if (ok) rates.push(r.value);
      else {
        failed.push(jobs[i].code);
        console.error(`rate ${jobs[i].code} failed`, r.status === "rejected" ? r.reason : "invalid value");
      }
    });
    if (!rates.length) throw new Error(`all rates failed: ${failed.join(", ")}`);
    return new Response(JSON.stringify({ rates, failed, fetchedAt: now.toISOString() }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("ptax failed", err);
    return new Response(JSON.stringify({ error: "Cotações indisponíveis no momento." }), {
      status: 502,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
