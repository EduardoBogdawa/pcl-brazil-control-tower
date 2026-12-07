import { tr } from '@/control-tower/i18n';
import { VACATION_FILE, VACATION_USAGE_ID, CALENDAR_CATEGORY } from '@/control-tower/calendar.js';

const PROMPT_LIBRARY_ID = 'prompt-library-pcl';

function slug(name) {
  return String(name).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'item';
}

export function subUsageId(panelId, linkName) {
  return panelId + '::' + slug(linkName);
}

// Multi-link panels are counted per report/access; the parent card itself is never a usage item.
export function usageItems(dashboards) {
  const items = [];
  dashboards.forEach((d) => {
    if (d.id !== PROMPT_LIBRARY_ID && d.links && d.links.length) {
      d.links.forEach((l) => {
        if (!l || !l.name) return;
        items.push({ id: subUsageId(d.id, l.name), name: l.name, url: l.url, links: [l], category: d.category, parentId: d.id, parentName: d.name });
      });
      // Opens recorded before per-item tracking only know the parent panel, so they stay as one frozen line.
      items.push({ id: d.id, name: tr('{0} · histórico geral', d.name), url: d.url, links: d.links, category: d.category, historyOf: d.id });
      return;
    }
    items.push(d);
  });
  items.push({ id: VACATION_USAGE_ID, name: tr('Calendário de férias'), url: VACATION_FILE.url, category: CALENDAR_CATEGORY, file: true });
  return items;
}
