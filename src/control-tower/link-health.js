import { icon } from '@/control-tower/icons.js';
import { tr, getLang } from '@/control-tower/i18n';
import { fetchLinkHealth, runLinkCheck } from '@/control-tower/store';

const STALE_MS = 20 * 3600 * 1000;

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

  function apply(rows) {
    byUrl = new Map(rows.map((r) => [r.url, r]));
    lastRun = rows.reduce((m, r) => (!m || r.checked_at > m ? r.checked_at : m), null);
    onChange();
  }

  function load() {
    return fetchLinkHealth().then((rows) => {
      apply(rows);
      if (lastRun && Date.now() - Date.parse(lastRun) < STALE_MS) return;
      return runLinkCheck().then(fetchLinkHealth).then(apply);
    }).catch((cause) => { console.error('link health failed', cause); });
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
    brokenOf,
    cardAlertHtml,
    brokenPanels: (dashboards) => dashboards.map((d) => ({ d, links: brokenOf(d) })).filter((x) => x.links.length),
  };
}
