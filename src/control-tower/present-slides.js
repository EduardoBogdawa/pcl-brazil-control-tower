import { icon, portalIcon } from '@/control-tower/icons.js';
import { tr, getLang } from '@/control-tower/i18n';
import { rateCardsHtml } from '@/control-tower/rates.js';

function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const locale = () => (getLang() === 'en' ? 'en-US' : 'pt-BR');
const TIMELINE_DAYS = 60;
const MAX_ROWS = 6;
const COL_ROWS = 5;

function list(rows, empty) {
  return rows.length ? '<ul class="present-list">' + rows.map((r, i) => r.replace('<li', '<li style="--i:' + i + '"')).join('') + '</ul>' : '<p class="present-empty">' + esc(empty) + '</p>';
}

function column(ico, title, count, body) {
  return '<section class="present-col"><header>' + icon(ico) + '<span>' + esc(title) + '</span><b>' + count + '</b></header>' + body + '</section>';
}

// Markers sit on a 0-60 day track; changes done in the last week stay at the start so the team sees them go live.
function timelineHtml(rows) {
  const ahead = rows.filter((r) => r.c.days >= 0 && r.c.days <= TIMELINE_DAYS);
  const ticks = [0, 15, 30, 45, 60].map((n) => '<span style="--x:' + (n / TIMELINE_DAYS) * 100 + '%">' + esc(n === 0 ? tr('Hoje') : '+' + n + 'd') + '</span>').join('');
  const marks = ahead.map((r, i) => '<i class="tl-mark ' + r.c.tone + '" style="--x:' + (r.c.days / TIMELINE_DAYS) * 100 + '%;--i:' + i + '" title="' + esc(r.d.name) + '"></i>').join('');
  return '<div class="tl-track" aria-hidden="true"><div class="tl-line"></div><div class="tl-week"></div>' + marks + '<div class="tl-ticks">' + ticks + '</div></div>'
    + list(rows.slice(0, MAX_ROWS).map(({ d, c }) => '<li class="tl-row ' + c.tone + '"><span class="present-days">' + (c.days > 0 ? c.days : c.days === 0 ? '0' : '✓') + '<small>' + esc(tr(c.days > 0 ? (c.days === 1 ? 'dia' : 'dias') : c.days === 0 ? 'hoje' : 'feito')) + '</small></span><b>' + esc(d.name) + '</b><span class="present-tag">' + esc(c.date) + '</span></li>'), '');
}

const TONES = { info: ['info', 'Informativo'], warning: ['alert', 'Atenção'], critical: ['alert', 'Crítico'] };
const TONE_ORDER = { critical: 0, warning: 1, info: 2 };

function noticesHtml(items) {
  const until = (iso) => tr('até {0}', new Date(iso).toLocaleString(locale(), { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }));
  return '<ul class="present-notices">' + items.map((a, i) => {
    const [ico, label] = TONES[a.tone] || TONES.info;
    return '<li class="pn pn-' + esc(a.tone) + '" style="--i:' + i + '"><span class="pn-ico">' + icon(ico) + '</span><p>' + esc(a.message) + '</p><footer><b>' + esc(tr(label)) + '</b><small>' + esc(until(a.expires_at)) + '</small></footer></li>';
  }).join('') + '</ul>';
}

/*
 * ctx: { stats, dashboards, categoryLabel, timeLabel, holidays, rates, cm, broken, notices }
 * Each fact appears on one slide only; optional data (holidays, rates) is left out while loading or unavailable.
 */
export function presentSlides(s, ctx) {
  const { stats, dashboards, categoryLabel, timeLabel, holidays, rates, cm, broken, notices } = ctx;
  const byId = new Map(dashboards.map((d) => [d.id, d]));
  const top = stats.map((x) => ({ x, d: byId.get(x.panel_id) })).filter((r) => r.d && !r.d.parentId).slice(0, MAX_ROWS);
  const n = (v) => Number(v).toLocaleString(locale());
  const slides = [];

  if (notices.length) {
    const sorted = notices.slice().sort((a, b) => (TONE_ORDER[a.tone] ?? 2) - (TONE_ORDER[b.tone] ?? 2)).slice(0, 4);
    const extra = notices.length - sorted.length;
    slides.push({ kicker: tr('Avisos do time'), title: tr(notices.length === 1 ? '{0} aviso ativo' : '{0} avisos ativos', notices.length), body: noticesHtml(sorted)
      + (extra > 0 ? '<p class="present-empty">' + esc(tr('+{0} outros avisos no app', extra)) + '</p>' : '') });
  }

  const tasks = s.todayTasks.slice(0, COL_ROWS).map((t) => '<li><b>' + esc(t.name) + '</b><small>' + esc(t.owner) + ' · ' + esc(tr(t.period)) + '</small></li>');
  const events = s.eventsWeek.slice(0, COL_ROWS).map(({ ev, offset }) => '<li><span class="present-when">' + esc(offset === 0 ? tr('Hoje') : offset === 1 ? tr('Amanhã') : tr('Em {0} dias', offset)) + '</span><b>' + esc(ev.title) + '</b><small>' + esc(timeLabel(ev)) + '</small></li>');
  const alert = broken.length
    ? '<p class="present-alert">' + icon('link') + '<span>' + esc(tr(broken.length === 1 ? '{0} painel com link fora do ar' : '{0} painéis com link fora do ar', broken.length)) + '</span><small>' + esc(broken.slice(0, 3).map(({ d }) => d.name).join(' · ')) + '</small></p>'
    : '';
  slides.push({ kicker: tr('Resumo do dia'), title: tr('Rotina e agenda'), body: '<div class="present-cols">'
    + column('checkSquare', tr('Atividades de hoje'), n(s.todayTasks.length), list(tasks, tr('Nenhuma atividade programada para hoje.')))
    + column('calendar', tr('Próximos 7 dias'), n(s.eventsWeek.length), list(events, tr('Nenhum evento nos próximos 7 dias.')))
    + '</div>' + alert });

  const upcoming = cm.filter((r) => r.c.days >= 0);
  if (cm.length) {
    const soon = upcoming.filter((r) => r.c.days <= 7).length;
    slides.push({ kicker: tr('Change Management'), title: soon ? tr('{0} trocas nos próximos 7 dias', soon) : tr('Linha do tempo das trocas'), body: timelineHtml(cm) });
  }

  const hasRates = Array.isArray(rates) && rates.length;
  const hol = Array.isArray(holidays) ? holidays.slice(0, COL_ROWS) : null;
  if (hasRates || (hol && hol.length)) {
    const holList = hol && hol.length
      ? list(hol.map((h) => '<li class="' + h.state + '"><span class="present-cc">' + esc(h.cc) + '</span><b>' + esc(h.name) + '</b><span class="present-tag">' + esc(h.when) + '</span></li>'), '')
      : '';
    slides.push({ kicker: tr('Comex'), title: tr('Câmbio e feriados'), body: (hasRates ? '<div class="present-fx">' + rateCardsHtml(rates, 'present-fx-card') + '</div>' : '')
      + (holList ? '<div class="present-sub">' + icon('calendar') + esc(tr('Feriados nas plantas · 30 dias')) + '</div>' + holList : '') });
  }

  if (top.length) {
    slides.push({ kicker: tr('Uso'), title: tr('Mais acessados pela equipe'), body: list(top.map(({ x, d }, i) => '<li><span class="present-when">' + String(i + 1).padStart(2, '0') + '</span>' + portalIcon(d) + '<b>' + esc(d.name) + '</b><small>' + esc(categoryLabel(d.category)) + '</small><span class="present-tag">' + esc(n(x.open_count)) + '</span></li>'), '') });
  }
  return slides;
}
