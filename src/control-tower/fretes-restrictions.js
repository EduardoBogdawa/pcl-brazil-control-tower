import { tr, getLang } from '@/control-tower/i18n';
import { icon } from '@/control-tower/icons.js';
import { loadHolidays, todayIn, daysBetween } from '@/control-tower/holidays.js';

const TZ = 'America/Sao_Paulo';
const CET_URL = 'https://www.cetsp.com.br';
const HOLIDAY_DAYS = 30;
// Municipal rotation (Portaria SMT): plate endings banned per weekday inside the mini-anel viário.
const ROTATION = { Mon: [1, 2], Tue: [3, 4], Wed: [5, 6], Thu: [7, 8], Fri: [9, 0] };
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const DAY_NAMES = { Mon: 'segunda-feira', Tue: 'terça-feira', Wed: 'quarta-feira', Thu: 'quinta-feira', Fri: 'sexta-feira' };

const RULES = [
  ['ZMRC · centro expandido', 'Caminhões proibidos de segunda a sexta das 5h às 21h e aos sábados das 10h às 14h. Domingos e feriados liberados.'],
  ['Vias com o mesmo horário da ZMRC', 'Av. Paulista, Rebouças, 23 de Maio, Nove de Julho, Bandeirantes, Jornalista Roberto Marinho e Marginal Pinheiros entre as pontes do Jaguaré e do Morumbi.'],
  ['Marginal Tietê', 'Trechos com restrição só nos picos: 5h às 9h e 17h às 21h nos dias úteis, 10h às 14h aos sábados.'],
  ['Rodízio pela placa', 'Dentro do mini-anel viário, caminhões e carros seguem o rodízio das 7h às 10h e das 17h às 20h, conforme o final da placa.'],
  ['VUC', 'Veículo urbano de carga pode circular na ZMRC, mas continua sujeito ao rodízio pela placa.'],
];

function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function spNow(now) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'short', hour: 'numeric', minute: 'numeric', hour12: false }).formatToParts(now);
  const get = (t) => parts.find((p) => p.type === t).value;
  const label = new Intl.DateTimeFormat(getLang() === 'en' ? 'en-US' : 'pt-BR', { timeZone: TZ, weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).format(now);
  return { day: get('weekday'), minutes: (Number(get('hour')) % 24) * 60 + Number(get('minute')), label };
}

const within = (m, ranges) => ranges.some(([a, b]) => m >= a * 60 && m < b * 60);

function status(now, holiday) {
  const s = spNow(now);
  const weekday = WEEKDAYS.includes(s.day);
  const zmrcHours = holiday ? [] : weekday ? [[5, 21]] : s.day === 'Sat' ? [[10, 14]] : [];
  const finals = !holiday && ROTATION[s.day] ? ROTATION[s.day] : null;
  return {
    label: s.label,
    zmrc: within(s.minutes, zmrcHours),
    zmrcSpan: zmrcHours.length ? (weekday ? '5h–21h' : '10h–14h') : '',
    finals,
    rotationNow: !!finals && within(s.minutes, [[7, 10], [17, 20]]),
  };
}

function chip(on, title, detail) {
  return '<div class="fr-status' + (on ? ' on' : '') + '"><i aria-hidden="true"></i><div><b>' + esc(title) + '</b><small>' + esc(detail) + '</small></div></div>';
}

function statusHtml(now, holiday) {
  const st = status(now, holiday);
  const zmrc = chip(st.zmrc, tr(st.zmrc ? 'ZMRC: caminhões restritos agora' : 'ZMRC: circulação liberada agora'),
    holiday ? tr('Feriado: {0}', holiday) : st.zmrcSpan ? tr('Restrição hoje: {0}', st.zmrcSpan) : tr('Sem restrição hoje'));
  const rot = chip(st.rotationNow, st.finals ? tr('Rodízio hoje: finais {0} e {1}', st.finals[0], st.finals[1]) : tr('Sem rodízio hoje'),
    st.finals ? tr(st.rotationNow ? 'Em vigor agora · 7h–10h e 17h–20h' : 'Fora do horário · 7h–10h e 17h–20h') : tr('Rodízio vale de segunda a sexta'));
  return '<div class="fr-status-row"><span class="fr-clock">' + icon('clock') + '<b>' + esc(tr('São Paulo agora')) + '</b><span>' + esc(st.label) + '</span></span>' + zmrc + rot + '</div>';
}

function plateResult(value) {
  const digits = String(value || '').replace(/\D/g, '');
  if (!digits) return esc(tr('Digite a placa ou o último número para ver o dia de rodízio.'));
  const last = Number(digits.charAt(digits.length - 1));
  const day = WEEKDAYS.find((d) => ROTATION[d].includes(last));
  return icon('calendar') + '<span>' + esc(tr('Final {0}: rodízio na {1}, das 7h às 10h e das 17h às 20h.', last, tr(DAY_NAMES[day]))) + '</span>';
}

function holidayList(hol, now) {
  if (hol === null) return '<p class="cx-hol-msg">' + esc(tr('Carregando feriados...')) + '</p>';
  if (hol === false) return '<p class="cx-hol-msg">' + esc(tr('Calendário de feriados indisponível no momento.')) + '</p>';
  const today = todayIn(TZ, now);
  const loc = getLang() === 'en' ? 'en-US' : 'pt-BR';
  const rows = (hol.BR || []).filter((h) => h.end >= today && daysBetween(today, h.start) <= HOLIDAY_DAYS);
  if (!rows.length) return '<p class="cx-hol-msg">' + esc(tr('Nenhum feriado nos próximos {0} dias.', HOLIDAY_DAYS)) + '</p>';
  return '<ul class="cx-hol-list">' + rows.map((h) => {
    const n = daysBetween(today, h.start);
    const when = n <= 0 ? tr('hoje') : n === 1 ? tr('amanhã') : tr('em {0} dias', n);
    const date = new Intl.DateTimeFormat(loc, { timeZone: 'UTC', weekday: 'short', day: '2-digit', month: 'short' }).format(new Date(h.start + 'T12:00:00Z'));
    return '<li class="' + (n <= 0 ? 'now' : n <= 7 ? 'soon' : '') + '"><span class="cx-hol-cc">BR</span><div class="cx-hol-id"><b>' + esc(getLang() === 'en' ? h.en : h.pt) + '</b><small>' + esc(date) + '</small></div><span class="cx-hol-when">' + esc(when) + '</span></li>';
  }).join('') + '</ul>';
}

export function restrictionsHtml() {
  const now = new Date();
  return '<section class="fr-restr"><div class="cx-block-head"><span>' + icon('alert') + esc(tr('Rodízio e restrições de circulação')) + '</span><small>' + esc(tr('São Paulo capital · referência, confirme na')) + ' <a href="' + CET_URL + '" target="_blank" rel="noopener noreferrer">CET' + icon('external') + '</a></small></div>'
    + '<div data-restr-status>' + statusHtml(now, '') + '</div>'
    + '<div class="fr-restr-grid"><div class="fr-plate"><label for="frPlate">' + esc(tr('Consultar placa')) + '</label><input id="frPlate" maxlength="8" autocomplete="off" placeholder="ABC1D23" data-plate><p aria-live="polite" data-plate-out>' + plateResult('') + '</p></div>'
    + '<ul class="fr-rules">' + RULES.map((r) => '<li><b>' + esc(tr(r[0])) + '</b><span>' + esc(tr(r[1])) + '</span></li>').join('') + '</ul></div>'
    + '<div class="cx-hol"><div class="cx-hol-head"><span>' + icon('calendar') + esc(tr('Feriados e rodovias')) + '</span><small>' + esc(tr('Em feriados a PRF costuma restringir veículos de carga com AET em rodovias federais de pista simples')) + '</small></div><div data-restr-hol aria-live="polite">' + holidayList(null, now) + '</div></div>'
    + '</section>';
}

// Stops itself once the Fretes view is replaced.
export function startRestrictions(hub) {
  const box = hub.querySelector('.fr-restr');
  if (!box) return;
  let hol = null;
  const holidayToday = () => {
    if (!hol) return '';
    const today = todayIn(TZ, new Date());
    const h = (hol.BR || []).find((x) => x.start <= today && today <= x.end);
    return h ? (getLang() === 'en' ? h.en : h.pt) : '';
  };
  const paint = () => {
    const now = new Date();
    box.querySelector('[data-restr-status]').innerHTML = statusHtml(now, holidayToday());
    box.querySelector('[data-restr-hol]').innerHTML = holidayList(hol, now);
  };
  const plate = box.querySelector('[data-plate]');
  plate.addEventListener('input', () => { box.querySelector('[data-plate-out]').innerHTML = plateResult(plate.value); });
  const year = new Date().getFullYear();
  loadHolidays([{ cc: 'BR', region: 'BR-SP' }], [year, year + 1])
    .then((h) => { hol = h; })
    .catch(() => { hol = false; })
    .then(() => { if (box.isConnected) paint(); });
  hub.addEventListener('toggle', () => { if (hub.open) paint(); });
  const timer = setInterval(() => {
    if (!box.isConnected) { clearInterval(timer); return; }
    if (hub.open && !document.hidden) box.querySelector('[data-restr-status]').innerHTML = statusHtml(new Date(), holidayToday());
  }, 30000);
}
