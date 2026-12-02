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
    const rates = await Promise.all(CURRENCIES.map(async (code) => {
      const list = await closings(code, from, to);
      const last = list[list.length - 1];
      const prev = list[list.length - 2];
      if (!last) return null;
      return {
        code,
        source: "PTAX",
        buy: last.cotacaoCompra,
        sell: last.cotacaoVenda,
        date: last.dataHoraCotacao.slice(0, 10),
        changePct: prev ? ((last.cotacaoVenda - prev.cotacaoVenda) / prev.cotacaoVenda) * 100 : null,
      };
    }));
    rates.push(await yuan(now).catch((e) => { console.error("yuan failed", e); return null; }));
    return new Response(JSON.stringify({ rates: rates.filter(Boolean), fetchedAt: now.toISOString() }), {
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
