import { tr, getLang } from '@/control-tower/i18n';
import { icon } from '@/control-tower/icons.js';
import { fetchDiesel } from '@/control-tower/store';
import { restrictionsHtml, startRestrictions } from '@/control-tower/fretes-restrictions.js';
import '@/control-tower/fretes.css';

export const FRETES_CATEGORY = 'Fretes';

const ANP_URL = 'https://www.gov.br/anp/pt-br/assuntos/precos-e-defesa-da-concorrencia/precos/levantamento-de-precos-de-combustiveis-ultimas-semanas-pesquisadas';
// ANP publishes once a week, so a few hours of browser cache never hides a new survey for long.
const DIESEL_CACHE = 'ct-diesel-v1';
const DIESEL_TTL = 6 * 3600 * 1000;
// Typical share of diesel in road freight cost, used only for the rough impact hint.
const DIESEL_SHARE = 0.35;

const SCOPES = [
  { id: 'BR', name: 'Brasil', note: 'Média nacional' },
  { id: 'RJ', name: 'Rio de Janeiro', note: 'Porto Real' },
  { id: 'SP', name: 'São Paulo', note: 'Clientes e fornecedores' },
];

// Volumetric factors in kg per m³.
const MODES = [
  { id: 'road', label: 'Rodoviário', factor: 300, rule: '1 m³ = 300 kg' },
  { id: 'air', label: 'Aéreo', factor: 167, rule: 'divisor 6.000' },
  { id: 'courier', label: 'Courier / expresso', factor: 200, rule: 'divisor 5.000' },
  { id: 'sea', label: 'Marítimo LCL', factor: 1000, rule: '1 m³ = 1.000 kg' },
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
const shortDate = (iso) => { const p = String(iso || '').split('-'); return p.length === 3 ? p[2] + '/' + p[1] : ''; };

function loadDiesel() {
  try {
    const c = JSON.parse(sessionStorage.getItem(DIESEL_CACHE) || 'null');
    if (c && Date.now() - c.at < DIESEL_TTL && c.data && Array.isArray(c.data.items)) return Promise.resolve(c.data);
  } catch { /* cache is optional */ }
  return fetchDiesel().then((data) => {
    try { sessionStorage.setItem(DIESEL_CACHE, JSON.stringify({ at: Date.now(), data })); } catch { /* optional */ }
    return data;
  });
}

function changeHtml(ch) {
  if (typeof ch !== 'number') return '<span class="fr-ch flat">—</span>';
  const dir = Math.abs(ch) < 0.005 ? 'flat' : ch > 0 ? 'up' : 'down';
  return '<span class="fr-ch ' + dir + '">' + (dir === 'up' ? '▲ ' : dir === 'down' ? '▼ ' : '') + esc(num(Math.abs(ch), 2)) + '%</span>';
}

function dieselRow(item, label) {
  if (!item) return '<div class="fr-diesel-row"><span>' + esc(label) + '</span><b>—</b><span class="fr-ch flat">—</span></div>';
  return '<div class="fr-diesel-row" title="' + esc(tr('{0} postos pesquisados', item.stations)) + '"><span>' + esc(label) + '</span><b>R$ ' + esc(num(item.price, 2)) + '<small>/l</small></b>' + changeHtml(item.changePct) + '</div>';
}

function dieselBody(state) {
  if (state === null) return '<p class="fx-msg"><span class="spin"></span>' + esc(tr('Buscando preço do diesel...')) + '</p>';
  if (state === false || !state.items.length) return '<p class="fx-msg">' + esc(tr('Preço do diesel indisponível no momento. Tente novamente mais tarde.')) + '</p>';
  const pick = (scope, product) => state.items.find((i) => i.scope === scope && i.product === product);
  const cards = SCOPES.map((s) => {
    const s10 = pick(s.id, 'S10');
    const s500 = pick(s.id, 'S500');
    if (!s10 && !s500) return '';
    return '<div class="fr-diesel-card"><div class="fr-diesel-top"><span class="fx-code">' + esc(s.id) + '</span><div><b>' + esc(tr(s.name)) + '</b><small>' + esc(tr(s.note)) + '</small></div></div>'
      + dieselRow(s10, 'Diesel S10') + dieselRow(s500, 'Diesel S500') + '</div>';
  }).join('');
  const br = pick('BR', 'S10');
  const impact = br && typeof br.changePct === 'number'
    ? '<p class="fr-impact">' + icon('info') + '<span>' + esc(tr('Impacto estimado no frete rodoviário: {0}% na semana', (br.changePct >= 0 ? '+' : '−') + num(Math.abs(br.changePct * DIESEL_SHARE), 2))) + ' <small>' + esc(tr('(diesel ≈ 35% do custo do transporte)')) + '</small></span></p>'
    : '';
  return '<div class="fr-diesel-grid">' + cards + '</div>' + impact;
}

function dieselHead(state) {
  const week = state && state.week ? tr('Semana {0} a {1}', shortDate(state.week.start), shortDate(state.week.end)) + ' · ' : '';
  return '<div class="cx-block-head"><span>' + icon('activity') + esc(tr('Diesel · preço médio de revenda')) + '</span><small>' + esc(week) + '<a href="' + ANP_URL + '" target="_blank" rel="noopener noreferrer">' + esc(tr('Levantamento semanal ANP')) + icon('external') + '</a></small></div>';
}

function calcHtml() {
  const field = (key, label, unit, value) => '<label class="fr-calc-field"><span>' + esc(tr(label)) + '</span><div class="fr-calc-input"><input type="number" inputmode="decimal" min="0" step="any" data-calc="' + key + '" value="' + value + '" aria-label="' + esc(tr(label)) + '"><em>' + esc(unit) + '</em></div></label>';
  return '<div class="fr-calc"><div class="cx-block-head"><span>' + icon('cube') + esc(tr('Calculadora de peso cubado')) + '</span><small>' + esc(tr('Cobra-se o maior entre o peso real e o cubado')) + '</small></div>'
    + '<div class="fr-modes" role="radiogroup" aria-label="' + esc(tr('Modal')) + '">' + MODES.map((m, i) => '<button type="button" role="radio" aria-checked="' + (i === 0) + '" data-mode="' + m.id + '"' + (i === 0 ? ' class="on"' : '') + '><b>' + esc(tr(m.label)) + '</b><small>' + esc(tr(m.rule)) + '</small></button>').join('') + '</div>'
    + '<div class="fr-calc-grid">' + field('l', 'Comprimento', 'cm', 120) + field('w', 'Largura', 'cm', 100) + field('h', 'Altura', 'cm', 90) + field('qty', 'Volumes', 'un', 1) + field('kg', 'Peso real total', 'kg', 150) + '</div>'
    + '<div class="fr-calc-out" aria-live="polite" data-calc-out></div></div>';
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
  return tile('Volume total', esc(num(m3, 3)) + ' m³')
    + tile('Peso cubado', esc(num(cubed, 1)) + ' kg')
    + tile('Peso real', esc(num(real, 1)) + ' kg')
    + tile('Peso taxável', esc(num(chargeable, 1)) + ' kg', 'main')
    + '<p class="fr-calc-note ' + (byVolume ? 'vol' : 'real') + '">' + icon(byVolume ? 'cube' : 'check') + esc(tr(byVolume ? 'A carga é volumosa: o frete será cobrado pelo peso cubado.' : 'A carga é densa: o frete será cobrado pelo peso real.')) + '</p>';
}

function glossaryHtml() {
  return '<details class="cx-inco"><summary><span>' + icon('book') + esc(tr('Glossário de frete')) + '</span><small>' + esc(tr('Taxas e documentos que aparecem nas cotações')) + '</small></summary>'
    + '<div class="cx-inco-grid">' + GLOSSARY.map((g) => '<div class="cx-inco-item"><div class="cx-inco-code"><b>' + esc(g[0]) + '</b></div><p>' + esc(tr(g[1])) + '</p></div>').join('') + '</div></details>';
}

export function fretesHubHtml() {
  return '<details class="cx-hub fr-hub"><summary class="cx-support-summary">' + icon('truck') + esc(tr('Apoio a Fretes · diesel, peso cubado e restrições')) + icon('chevronDown') + '</summary><div class="cx-support-body">'
    + '<section class="fr-diesel" data-diesel>' + dieselHead(null) + '<div aria-live="polite" data-diesel-body>' + dieselBody(null) + '</div></section>'
    + calcHtml()
    + restrictionsHtml()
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
  const diesel = hub.querySelector('[data-diesel]');
  const paintDiesel = (state) => {
    if (!diesel.isConnected) return;
    diesel.querySelector('.cx-block-head').outerHTML = dieselHead(state);
    diesel.querySelector('[data-diesel-body]').innerHTML = dieselBody(state);
  };
  loadDiesel().then(paintDiesel).catch((cause) => { console.error('diesel load failed', cause); paintDiesel(false); });
  startRestrictions(hub);
}
