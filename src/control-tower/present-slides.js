import { icon, portalIcon } from '@/control-tower/icons.js';
import { tr, getLang } from '@/control-tower/i18n';
import { rateCardsHtml } from '@/control-tower/rates.js';

function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const locale = () => (getLang() === 'en' ? 'en-US' : 'pt-BR');
const TIMELINE_DAYS = 60;
const MAX_ROWS = 6;

function big(cls, ico, v, label, sub) {
  return '<div class="present-big ' + cls + '"><span class="present-big-ico">' + icon(ico) + '</span><b>' + v + '</b><span>' + esc(label) + '</span>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</div>';
}

function list(rows, empty) {
  return rows.length ? '<ul class="present-list">' + rows.map((r, i) => r.replace('<li', '<li style="--i:' + i + '"')).join('') + '</ul>' : '<p class="present-empty">' + esc(empty) + '</p>';
}

// Markers sit on a 0-60 day track; changes done in the last week stay at the start so the team sees them go live.
function timelineHtml(rows) {
  const ahead = rows.filter((r) => r.c.days >= 0 && r.c.days <= TIMELINE_DAYS);
  const ticks = [0, 15, 30, 45, 60].map((n) => '<span style="--x:' + (n / TIMELINE_DAYS) * 100 + '%">' + esc(n === 0 ? tr('Hoje') : '+' + n + 'd') + '</span>').join('');
  const marks = ahead.map((r, i) => '<i class="tl-mark ' + r.c.tone + '" style="--x:' + (r.c.days / TIMELINE_DAYS) * 100 + '%;--i:' + i + '" title="' + esc(r.d.name) + '"></i>').join('');
  return '<div class="tl-track" aria-hidden="true"><div class="tl-line"></div><div class="tl-week"></div>' + marks + '<div class="tl-ticks">' + ticks + '</div></div>'
    + list(rows.slice(0, MAX_ROWS).map(({ d, c }) => '<li class="tl-row ' + c.tone + '"><span class="present-days">' + (c.days > 0 ? c.days : c.days === 0 ? '0' : '✓') + '<small>' + esc(tr(c.days > 0 ? (c.days === 1 ? 'dia' : 'dias') : c.days === 0 ? 'hoje' : 'feito')) + '</small></span><b>' + esc(d.name) + '</b><span class="present-tag">' + esc(c.date) + '</span></li>'), '');
}

/*
 * ctx: { stats, dashboards, categoryLabel, timeLabel, holidays, rates, announcements, cm, broken }
 * Optional data (holidays, rates) is null while loading or unavailable; that slide is then left out.
 */
export function presentSlides(s, ctx) {
  const { stats, dashboards, categoryLabel, timeLabel, holidays, rates, announcements, cm, broken } = ctx;
  const byId = new Map(dashboards.map((d) => [d.id, d]));
  const top = stats.map((x) => ({ x, d: byId.get(x.panel_id) })).filter((r) => r.d).slice(0, MAX_ROWS);
  const date = new Date().toLocaleDateString(locale(), { weekday: 'long', day: '2-digit', month: 'long' });
  const n = (v) => Number(v).toLocaleString(locale());
  const upcoming = cm.filter((r) => r.c.days >= 0);
  const soon = upcoming.filter((r) => r.c.days <= 7);
  const slides = [];

  if (announcements.length) {
    slides.push({ kicker: tr('Aviso do time'), title: tr(announcements.length === 1 ? 'Atenção, equipe' : '{0} avisos ativos', announcements.length), body: '<div class="present-ann">' + announcements.slice(0, 3).map((a, i) => '<div class="present-ann-item ' + esc(a.tone) + '" style="--i:' + i + '">' + icon(a.tone === 'info' ? 'info' : 'alert') + '<p>' + esc(a.message) + '</p></div>').join('') + '</div>' });
  }

  slides.push({ kicker: date, title: tr('Painel do dia'), body: '<div class="present-grid">'
    + big(soon.length ? 'b-alert' : 'b-ok', 'repeat', n(soon.length), tr('trocas de CM em 7 dias'), tr('{0} programadas no total', upcoming.length))
    + big('b-tasks', 'checkSquare', n(s.todayTasks.length), tr('atividades hoje'), tr('Rotina da equipe'))
    + big('b-today', 'calendar', n(s.eventsToday.length), tr('eventos hoje'), tr('{0} nos próximos 7 dias', s.eventsWeek.length))
    + big(broken.length ? 'b-alert' : 'b-ok', 'link', n(broken.length), tr(broken.length === 1 ? 'painel com link fora do ar' : 'painéis com link fora do ar'), tr('Verificação automática diária'))
    + '</div>' });

  if (cm.length) slides.push({ kicker: tr('Change Management'), title: tr('Linha do tempo das trocas'), body: timelineHtml(cm) });

  if (Array.isArray(rates) && rates.length) {
    slides.push({ kicker: tr('Comex'), title: tr('Cotações do dia'), body: '<div class="present-fx">' + rateCardsHtml(rates, 'present-fx-card') + '</div><p class="present-note">' + esc(tr('Venda em reais · PTAX Banco Central (yuan: referência do BCE)')) + '</p>' });
  }

  slides.push({ kicker: tr('Agenda'), title: tr('Próximos eventos'), body: list(s.eventsWeek.slice(0, MAX_ROWS).map(({ ev, offset }) => '<li><span class="present-when">' + esc(offset === 0 ? tr('Hoje') : offset === 1 ? tr('Amanhã') : tr('Em {0} dias', offset)) + '</span><b>' + esc(ev.title) + '</b><small>' + esc(timeLabel(ev)) + '</small></li>'), tr('Nenhum evento nos próximos 7 dias.')) });
  slides.push({ kicker: tr('Rotina'), title: tr('Atividades de hoje'), body: list(s.todayTasks.slice(0, MAX_ROWS).map((t) => '<li><span class="present-when">' + esc(t.owner) + '</span><b>' + esc(t.name) + '</b><small>' + esc(tr(t.period)) + '</small></li>'), tr('Nenhuma atividade programada para hoje.')) });

  if (Array.isArray(holidays)) {
    slides.push({ kicker: tr('Plantas e parceiros'), title: tr('Feriados nos próximos 30 dias'), body: list(holidays.slice(0, MAX_ROWS).map((h) => '<li class="' + h.state + '"><span class="present-cc">' + esc(h.cc) + '</span><b>' + esc(h.name) + '</b><small>' + esc(h.country) + ' · ' + esc(h.range) + (h.estimated ? ' · ' + esc(tr('período estimado')) : '') + '</small><span class="present-tag">' + esc(h.when) + '</span></li>'), tr('Nenhum feriado nas plantas nos próximos 30 dias.')) });
  }

  if (top.length) {
    slides.push({ kicker: tr('Visão Geral'), title: tr('Mais acessados pela equipe'), body: list(top.map(({ x, d }, i) => '<li><span class="present-when">' + String(i + 1).padStart(2, '0') + '</span>' + portalIcon(d) + '<b>' + esc(d.name) + '</b><small>' + esc(categoryLabel(d.category)) + '</small><span class="present-tag">' + esc(n(x.open_count)) + ' ' + esc(tr(x.open_count === 1 ? 'acesso' : 'acessos')) + '</span></li>'), '') });
  }

  if (broken.length) {
    slides.push({ kicker: tr('Saúde dos links'), title: tr('Painéis com link fora do ar'), body: list(broken.slice(0, MAX_ROWS).map(({ d, links }) => '<li class="now">' + portalIcon(d) + '<b>' + esc(d.name) + '</b><small>' + esc(links.map((l) => l.name).join(' · ')) + '</small></li>'), '') });
  }
  return slides;
}
