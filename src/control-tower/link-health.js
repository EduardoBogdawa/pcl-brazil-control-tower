import { icon } from '@/control-tower/icons.js';
import { tr, getLang } from '@/control-tower/i18n';
import { fetchLinkHealth, runLinkCheck } from '@/control-tower/store';

const STALE_MS = 20 * 3600 * 1000;
// The server re-checks each URL on its own schedule, so the browser only needs to nudge it now and then.
const RUN_KEY = 'ct-link-check-at';
const RUN_EVERY_MS = 30 * 60 * 1000;

function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// Intranet-only sites never answer the server, so "unreachable" only counts once a link has worked before.
const isBroken = (h) => h && (h.state === 'down' || (h.state === 'unreachable' && h.ever_ok));

function panelLinks(d) {
  const out = [];
  if (d.url) out.push({ name: d.name, url: String(d.url).trim() });
  (d.links || []).forEach((l) => { if (l && l.url) out.push({ name: l.name || d.name, url: String(l.url).trim() }); });
  return out;
}

export function createLinkHealth({ onChange }) {
  let byUrl = new Map();
  let lastRun = null;
  let state = 'idle';
  let seq = 0;

  function setState(next) {
    if (state === next) return;
    state = next;
    onChange();
  }

  function apply(rows) {
    byUrl = new Map(rows.map((r) => [r.url, r]));
    lastRun = rows.reduce((m, r) => (!m || r.checked_at > m ? r.checked_at : m), null);
    onChange();
  }

  function dueRun() {
    let at = 0;
    try { at = Number(localStorage.getItem(RUN_KEY)) || 0; } catch { /* optional */ }
    return Date.now() - at >= RUN_EVERY_MS;
  }

  function markRun() {
    try { localStorage.setItem(RUN_KEY, String(Date.now())); } catch { /* optional */ }
  }

  function load() {
    const id = ++seq;
    if (state !== 'unavailable') state = 'checking';
    return fetchLinkHealth().then((rows) => {
      if (id !== seq) return;
      const run = dueRun();
      if (!run) state = 'ok';
      apply(rows);
      if (!run) return;
      return runLinkCheck().then(fetchLinkHealth).then((fresh) => {
        markRun();
        if (id !== seq) return;
        state = 'ok';
        apply(fresh);
      });
    }).catch((cause) => {
      console.error('link health failed', cause);
      if (id === seq) setState('unavailable');
    });
  }

  // Shown instead of silence so a failed check is never mistaken for "all links ok".
  function noticeHtml() {
    if (state !== 'unavailable') return '';
    const stale = lastRun && Date.now() - Date.parse(lastRun) >= STALE_MS;
    const when = lastRun ? new Date(lastRun).toLocaleDateString(getLang() === 'en' ? 'en-US' : 'pt-BR', { day: '2-digit', month: '2-digit' }) : '';
    return '<div class="link-alert link-check-off" role="status">' + icon('alert') + '<span><b>' + esc(tr('Verificação de links indisponível')) + '</b>'
      + (when ? '<small>' + esc(tr(stale ? 'Último resultado de {0}, pode estar desatualizado' : 'Último resultado de {0}', when)) + '</small>' : '') + '</span></div>';
  }

  function brokenOf(d) {
    return panelLinks(d).filter((l) => isBroken(byUrl.get(l.url))).map((l) => ({ ...l, status: byUrl.get(l.url).status }));
  }

  function cardAlertHtml(d) {
    const list = brokenOf(d);
    if (!list.length) return '';
    const when = lastRun ? new Date(lastRun).toLocaleDateString(getLang() === 'en' ? 'en-US' : 'pt-BR', { day: '2-digit', month: '2-digit' }) : '';
    const what = list.length === 1 && list[0].name !== d.name ? tr('"{0}" não respondeu', list[0].name) : tr(list.length === 1 ? 'Link fora do ar' : '{0} links fora do ar', list.length);
    return '<div class="link-alert" role="status" title="' + esc(list.map((l) => l.name + (l.status ? ' (' + l.status + ')' : '')).join(' · ')) + '">' + icon('alert') + '<span><b>' + esc(what) + '</b><small>' + esc(tr('Verificação automática de {0}', when)) + '</small></span></div>';
  }

  return {
    load,
    status: () => state,
    isUnavailable: () => state === 'unavailable',
    noticeHtml,
    brokenOf,
    cardAlertHtml,
    brokenPanels: (dashboards) => dashboards.map((d) => ({ d, links: brokenOf(d) })).filter((x) => x.links.length),
  };
}
