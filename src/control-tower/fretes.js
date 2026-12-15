import { tr, getLang } from '@/control-tower/i18n';
import { icon } from '@/control-tower/icons.js';
import { loadHolidays, todayIn } from '@/control-tower/holidays.js';
import '@/control-tower/fretes.css';

export const FRETES_CATEGORY = 'Fretes';

const SP_TZ = 'America/Sao_Paulo';
const CET_URL = 'https://www.cetsp.com.br';

// Volumetric factors in kg per m³.
const MODES = [
  { id: 'road', label: 'Rodoviário', factor: 300, rule: '1 m³ = 300 kg' },
  { id: 'air', label: 'Aéreo', factor: 167, rule: 'divisor 6.000' },
  { id: 'courier', label: 'Courier / expresso', factor: 200, rule: 'divisor 5.000' },
  { id: 'sea', label: 'Marítimo LCL', factor: 1000, rule: '1 m³ = 1.000 kg' },
];

// Typical Brazilian road capacities (net kg, useful m³, PBR pallets); carriers' bodies vary.
const VEHICLES = [
  { name: 'VUC', kg: 3000, m3: 22, pallets: 6, note: 'Circula na ZMRC de SP' },
  { name: '3/4', kg: 4000, m3: 25, pallets: 8, note: 'Entregas urbanas' },
  { name: 'Toco', kg: 6000, m3: 40, pallets: 10, note: 'Eixo simples' },
  { name: 'Truck', kg: 12000, m3: 50, pallets: 14, note: 'Eixo duplo' },
  { name: 'Carreta', kg: 25000, m3: 90, pallets: 28, note: 'Semirreboque 14,8 m' },
];

const GLOSSARY = [
  ['CT-e', 'Conhecimento de Transporte eletrônico: documento fiscal que acompanha cada frete.'],
  ['MDF-e', 'Manifesto que agrupa os CT-e e notas de uma mesma viagem.'],
  ['Frete-peso', 'Valor base cobrado pelo maior entre o peso real e o peso cubado.'],
  ['Ad valorem', 'Percentual sobre o valor da nota fiscal que cobre o seguro da carga.'],
  ['GRIS', 'Gerenciamento de risco: percentual sobre o valor da carga para escolta e rastreamento.'],
  ['TDE', 'Taxa de dificuldade de entrega, cobrada em locais com acesso ou espera difíceis.'],
  ['TRT', 'Taxa de restrição de trânsito, aplicada em cidades com horários limitados para caminhões.'],
  ['FTL / LTL', 'Carga lotação (veículo dedicado) ou fracionada (dividida com outros clientes).'],
  ['CIF / FOB', 'No frete nacional: CIF o remetente paga o frete; FOB o destinatário paga.'],
  ['Milk run', 'Coleta programada em vários fornecedores numa mesma rota até a planta.'],
];

function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const loc = () => (getLang() === 'en' ? 'en-US' : 'pt-BR');
const num = (n, d) => n.toLocaleString(loc(), { minimumFractionDigits: d, maximumFractionDigits: d });

function calcHtml() {
  const field = (key, label, unit, value) => '<label class="fr-calc-field"><span>' + esc(tr(label)) + '</span><div class="fr-calc-input"><input type="number" inputmode="decimal" min="0" step="any" data-calc="' + key + '" value="' + value + '" aria-label="' + esc(tr(label)) + '"><em>' + esc(unit) + '</em></div></label>';
  return '<div class="fr-calc fr-panel"><div class="cx-block-head"><span>' + icon('cube') + esc(tr('Calculadora de peso cubado')) + '</span><small>' + esc(tr('Cobra-se o maior entre o peso real e o cubado')) + '</small></div>'
    + '<div class="fr-modes" role="radiogroup" aria-label="' + esc(tr('Modal')) + '">' + MODES.map((m, i) => '<button type="button" role="radio" aria-checked="' + (i === 0) + '" data-mode="' + m.id + '"' + (i === 0 ? ' class="on"' : '') + '><b>' + esc(tr(m.label)) + '</b><small>' + esc(tr(m.rule)) + '</small></button>').join('') + '</div>'
    + '<div class="fr-calc-grid">' + field('l', 'Comprimento', 'cm', 120) + field('w', 'Largura', 'cm', 100) + field('h', 'Altura', 'cm', 90) + field('qty', 'Volumes', 'un', 1) + field('kg', 'Peso real total', 'kg', 150) + '</div>'
    + '<div class="fr-calc-out" aria-live="polite" data-calc-out></div></div>';
}

function vehicleFor(kg, m3) {
  return VEHICLES.find((v) => kg <= v.kg && m3 <= v.m3) || null;
}

function calcResult(root) {
  const v = (k) => Math.max(0, Number(root.querySelector('[data-calc="' + k + '"]').value) || 0);
  const mode = MODES.find((m) => m.id === (root.querySelector('[data-mode].on') || {}).dataset?.mode) || MODES[0];
  const m3 = (v('l') * v('w') * v('h') / 1e6) * v('qty');
  const cubed = m3 * mode.factor;
  const real = v('kg');
  const chargeable = Math.max(real, cubed);
  const byVolume = cubed > real;
  const tile = (label, value, cls) => '<div class="fr-out' + (cls ? ' ' + cls : '') + '"><small>' + esc(tr(label)) + '</small><b>' + value + '</b></div>';
  let fit = '';
  if (mode.id === 'road' && m3 > 0) {
    const veh = vehicleFor(real, m3);
    fit = '<p class="fr-calc-fit">' + icon('truck') + '<span>' + (veh
      ? esc(tr('Veículo mínimo sugerido: {0}', veh.name)) + ' <small>' + esc(tr('ocupa {0}% do peso e {1}% do volume', Math.round(real / veh.kg * 100), Math.round(m3 / veh.m3 * 100))) + '</small>'
      : esc(tr('Acima da capacidade de uma carreta: divida em mais de um veículo.'))) + '</span></p>';
  }
  return tile('Volume total', esc(num(m3, 3)) + ' m³')
    + tile('Peso cubado', esc(num(cubed, 1)) + ' kg')
    + tile('Peso real', esc(num(real, 1)) + ' kg')
    + tile('Peso taxável', esc(num(chargeable, 1)) + ' kg', 'main')
    + '<p class="fr-calc-note ' + (byVolume ? 'vol' : 'real') + '">' + icon(byVolume ? 'cube' : 'check') + esc(tr(byVolume ? 'A carga é volumosa: o frete será cobrado pelo peso cubado.' : 'A carga é densa: o frete será cobrado pelo peso real.')) + '</p>'
    + fit;
}

// Only the truck zone (ZMRC) status is kept; the zone is closed weekdays 5h-21h and Saturdays 10h-14h, open on holidays.
function zmrcState(now, holiday) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: SP_TZ, weekday: 'short', hour: 'numeric', minute: 'numeric', hour12: false }).formatToParts(now);
  const get = (t) => parts.find((p) => p.type === t).value;
  const day = get('weekday');
  const m = (Number(get('hour')) % 24) * 60 + Number(get('minute'));
  const span = holiday ? null : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].includes(day) ? [5, 21] : day === 'Sat' ? [10, 14] : null;
  return { on: !!span && m >= span[0] * 60 && m < span[1] * 60, span };
}

function zmrcHtml(now, holiday) {
  const st = zmrcState(now, holiday);
  const detail = holiday ? tr('Feriado: {0}', holiday) : st.span ? tr('Restrição hoje: {0}h às {1}h', st.span[0], st.span[1]) : tr('Sem restrição hoje');
  return '<div class="fr-status' + (st.on ? ' on' : '') + '"><i aria-hidden="true"></i><div><b>' + esc(tr(st.on ? 'Caminhões restritos agora' : 'Circulação de caminhões liberada')) + '</b><small>' + esc(detail) + '</small></div></div>';
}

function sideHtml() {
  return '<div class="fr-side">'
    + '<div class="fr-panel"><div class="cx-block-head"><span>' + icon('alert') + esc(tr('ZMRC · São Paulo')) + '</span><small><a href="' + CET_URL + '" target="_blank" rel="noopener noreferrer">CET' + icon('external') + '</a></small></div>'
    + '<div data-zmrc aria-live="polite">' + zmrcHtml(new Date(), '') + '</div>'
    + '<p class="fr-hint">' + esc(tr('Centro expandido: seg a sex 5h–21h, sáb 10h–14h. VUC é liberado.')) + '</p>'
    + '<p class="cx-ref-note">' + esc(tr('Referência revisada em dez/2026')) + '</p></div>'
    + '<div class="fr-panel"><div class="cx-block-head"><span>' + icon('truck') + esc(tr('Capacidade dos veículos')) + '</span><small>' + esc(tr('Valores típicos')) + '</small></div>'
    + '<ul class="fr-fleet">' + VEHICLES.map((v) => '<li><b>' + esc(v.name) + '</b><span>' + esc(num(v.kg / 1000, 0)) + ' t · ' + v.m3 + ' m³ · ' + v.pallets + ' ' + esc(tr('pallets')) + '</span><small>' + esc(tr(v.note)) + '</small></li>').join('') + '</ul>'
    + '<p class="cx-ref-note">' + esc(tr('Referência revisada em dez/2026')) + '</p></div>'
    + '</div>';
}

function glossaryHtml() {
  return '<details class="cx-inco"><summary><span>' + icon('book') + esc(tr('Glossário de frete')) + '</span><small>' + esc(tr('Taxas e documentos que aparecem nas cotações')) + '</small></summary>'
    + '<div class="cx-inco-grid">' + GLOSSARY.map((g) => '<div class="cx-inco-item"><div class="cx-inco-code"><b>' + esc(g[0]) + '</b></div><p>' + esc(tr(g[1])) + '</p></div>').join('') + '</div></details>';
}

export function fretesHubHtml() {
  return '<details class="cx-hub fr-hub"><summary class="cx-support-summary">' + icon('truck') + esc(tr('Apoio a Fretes · peso cubado, veículos e glossário')) + icon('chevronDown') + '</summary><div class="cx-support-body">'
    + '<div class="fr-layout">' + calcHtml() + sideHtml() + '</div>'
    + glossaryHtml()
    + '</div></details>';
}

export function bindFretesHub(root) {
  const hub = root.querySelector('.fr-hub');
  if (!hub) return;
  const out = hub.querySelector('[data-calc-out]');
  const paintCalc = () => { out.innerHTML = calcResult(hub); };
  hub.querySelectorAll('[data-calc]').forEach((input) => input.addEventListener('input', paintCalc));
  hub.querySelectorAll('[data-mode]').forEach((b) => {
    b.onclick = () => {
      hub.querySelectorAll('[data-mode]').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', String(x === b)); });
      paintCalc();
    };
  });
  paintCalc();

  let hol = null;
  const holidayToday = () => {
    const today = todayIn(SP_TZ, new Date());
    const h = ((hol && hol.BR) || []).find((x) => x.start <= today && today <= x.end);
    return h ? (getLang() === 'en' ? h.en : h.pt) : '';
  };
  const zmrc = hub.querySelector('[data-zmrc]');
  const paintZmrc = () => { zmrc.innerHTML = zmrcHtml(new Date(), holidayToday()); };
  // Next year too, so a page left open over New Year still knows Jan 1.
  const year = Number(todayIn(SP_TZ, new Date()).slice(0, 4));
  loadHolidays([{ cc: 'BR', region: 'BR-SP' }], [year, year + 1])
    .then((h) => { hol = h; })
    .catch(() => { hol = null; })
    .then(() => { if (zmrc.isConnected) paintZmrc(); });
  hub.addEventListener('toggle', () => { if (hub.open) paintZmrc(); });
  const timer = setInterval(() => {
    if (!zmrc.isConnected) { clearInterval(timer); return; }
    if (hub.open && !document.hidden) paintZmrc();
  }, 60000);
}
