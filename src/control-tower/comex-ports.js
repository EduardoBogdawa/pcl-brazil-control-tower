import { tr, getLang } from '@/control-tower/i18n';
import { icon } from '@/control-tower/icons.js';
import { todayIn, daysBetween } from '@/control-tower/holidays.js';

const TZ = 'America/Sao_Paulo';
const SOON_DAYS = 14;

// Fixed-date municipal and state holidays of the gateways the team ships through; national ones already show in the plant agenda.
const PORTS = [
  { city: 'Santos', uf: 'SP', gate: 'Porto de Santos', kind: 'anchor', days: [['01-26', 'Aniversário de Santos'], ['07-09', 'Revolução Constitucionalista (SP)'], ['09-08', 'N. Sra. do Monte Serrat']] },
  { city: 'Rio de Janeiro', uf: 'RJ', gate: 'Porto do Rio · Galeão', kind: 'anchor', days: [['01-20', 'São Sebastião'], ['04-23', 'São Jorge (RJ)']] },
  { city: 'Paranaguá', uf: 'PR', gate: 'Porto de Paranaguá', kind: 'anchor', days: [['07-29', 'Aniversário de Paranaguá']] },
  { city: 'Itajaí', uf: 'SC', gate: 'Itajaí · Navegantes', kind: 'anchor', days: [['06-15', 'Aniversário de Itajaí']] },
  { city: 'Vitória', uf: 'ES', gate: 'Porto de Vitória', kind: 'anchor', days: [['09-08', 'Aniversário de Vitória']] },
  { city: 'Guarulhos', uf: 'SP', gate: 'Aeroporto GRU', kind: 'plane', days: [['07-09', 'Revolução Constitucionalista (SP)'], ['12-08', 'Imaculada Conceição']] },
  { city: 'Campinas', uf: 'SP', gate: 'Aeroporto Viracopos', kind: 'plane', days: [['07-09', 'Revolução Constitucionalista (SP)'], ['12-08', 'N. Sra. da Conceição']] },
];

const WATCH = [
  ['Receita Federal', 'Greve ou operação padrão dos auditores atrasa o desembaraço, principalmente nos canais amarelo e vermelho.', 'https://www.sindifisconacional.org.br', 'Sindifisco'],
  ['ANVISA e MAPA', 'Paralisações travam cargas com anuência e a inspeção de embalagens de madeira (ISPM 15).', 'https://www.gov.br/anvisa/pt-br', 'ANVISA'],
  ['Portuários e estiva', 'Afetam atracação, operação de navios e retirada de contêineres no terminal.', 'https://www.portodesantos.com.br', 'Porto de Santos'],
  ['Caminhoneiros', 'Bloqueios nas rodovias de acesso aos portos e aeroportos atrasam coletas e entregas.', 'https://www.gov.br/prf/pt-br', 'PRF'],
];

function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function fmtDay(iso) {
  return new Intl.DateTimeFormat(getLang() === 'en' ? 'en-US' : 'pt-BR', { timeZone: 'UTC', weekday: 'short', day: '2-digit', month: 'short' }).format(new Date(iso + 'T12:00:00Z'));
}

// Anonymous Gregorian algorithm; returns Easter Sunday as yyyy-mm-dd.
function easter(year) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return year + '-' + String(month).padStart(2, '0') + '-' + String(day).padStart(2, '0');
}

const addDays = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);

// Corpus Christi is a municipal holiday in every listed gateway city.
const movable = (year) => [{ iso: addDays(easter(year), 60), name: 'Corpus Christi' }];

function nextLocal(port, today) {
  const year = Number(today.slice(0, 4));
  const options = [year, year + 1].flatMap((y) => port.days.map(([md, name]) => ({ iso: y + '-' + md, name })).concat(movable(y)))
    .map((o) => ({ ...o, n: daysBetween(today, o.iso) }))
    .filter((o) => o.n >= 0);
  return options.sort((a, b) => a.n - b.n)[0];
}

function whenLabel(n) {
  if (n <= 0) return tr('hoje');
  return n === 1 ? tr('amanhã') : tr('em {0} dias', n);
}

export function portsHtml(now) {
  const today = todayIn(TZ, now);
  const rows = PORTS.map((p) => ({ p, h: nextLocal(p, today) })).sort((a, b) => a.h.n - b.h.n);
  return '<div class="cx-hol cx-ports" data-ports><div class="cx-hol-head"><span>' + icon('anchor') + esc(tr('Feriados locais em portos e aeroportos')) + '</span><small>' + esc(tr('Próximo feriado municipal ou estadual de cada saída')) + '</small></div>'
    + '<ul class="cx-port-list">' + rows.map(({ p, h }) => '<li class="' + (h.n <= 0 ? 'now' : h.n <= SOON_DAYS ? 'soon' : '') + '">'
      + '<span class="cx-port-ico">' + icon(p.kind) + '</span>'
      + '<div class="cx-hol-id"><b>' + esc(p.city) + ' <em>' + esc(p.uf) + '</em></b><small>' + esc(p.gate) + ' · ' + esc(tr(h.name)) + ' · ' + esc(fmtDay(h.iso)) + '</small></div>'
      + '<span class="cx-hol-when">' + esc(whenLabel(h.n)) + '</span></li>').join('') + '</ul>'
    + '<p class="cx-ref-note">' + esc(tr('Datas revisadas em dez/2026 · confirme no calendário oficial do município')) + '</p>'
    + '<p class="cx-port-note">' + icon('info') + '<span>' + esc(tr('Portos operam 24h, mas Receita, ANVISA e MAPA trabalham em plantão nos feriados: o desembaraço pode atrasar. Confirme no calendário oficial do município.')) + '</span></p></div>';
}

export function strikesHtml() {
  return '<div class="cx-watch"><div class="cx-hol-head"><span>' + icon('alert') + esc(tr('Paralisações que afetam o Comex')) + '</span><small>' + esc(tr('O que acompanhar e onde conferir')) + '</small></div>'
    + '<div class="cx-watch-grid">' + WATCH.map((w) => '<a class="cx-watch-item" href="' + w[2] + '" target="_blank" rel="noopener noreferrer"><b>' + esc(tr(w[0])) + '</b><p>' + esc(tr(w[1])) + '</p><span>' + esc(w[3]) + icon('external') + '</span></a>').join('') + '</div>'
    + '<p class="cx-port-note">' + icon('clock') + '<span>' + esc(tr('Em feriados ou paralisações, antecipe o registro da DUIMP/DI e confirme o deadline do navio com o agente de carga.')) + '</span></p></div>';
}
