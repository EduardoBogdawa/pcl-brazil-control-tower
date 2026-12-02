import { icon } from '@/control-tower/icons.js';
import { tr, getLang } from '@/control-tower/i18n';
import { fetchAnnouncements, createAnnouncement, removeAnnouncement } from '@/control-tower/store';

// Hiding a banner is personal, so it stays in this browser; the notice keeps showing for everyone else.
const HIDDEN_KEY = 'ct-announcements-hidden';
const REFRESH_MS = 5 * 60 * 1000;
const MAX_LEN = 200;
const TONES = [['info', 'info', 'Informativo'], ['warning', 'alert', 'Atenção'], ['critical', 'alert', 'Crítico']];
const DURATIONS = [['today', 'Até o fim do dia'], ['1', '24 horas'], ['3', '3 dias'], ['7', '7 dias']];

function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function loadHidden() {
  try { const v = JSON.parse(localStorage.getItem(HIDDEN_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}

function expiryFrom(choice) {
  const d = new Date();
  if (choice === 'today') { d.setHours(23, 59, 0, 0); return d.toISOString(); }
  return new Date(d.getTime() + Number(choice) * 86400000).toISOString();
}

function untilLabel(iso) {
  const loc = getLang() === 'en' ? 'en-US' : 'pt-BR';
  return tr('até {0}', new Date(iso).toLocaleString(loc, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }));
}

const toneIcon = (t) => (TONES.find((x) => x[0] === t) || TONES[0])[1];

export function createAnnouncements({ host, sheet, showToast, onChange }) {
  let items = [];
  let hidden = loadHidden();
  const bar = document.createElement('div');
  bar.className = 'ann-stack';
  bar.setAttribute('aria-live', 'polite');
  host.prepend(bar);

  function saveHidden() {
    const ids = new Set(items.map((a) => a.id));
    hidden = hidden.filter((id) => ids.has(id));
    try { localStorage.setItem(HIDDEN_KEY, JSON.stringify(hidden)); } catch { /* optional */ }
  }

  function drawBar() {
    const now = Date.now();
    const shown = items.filter((a) => Date.parse(a.expires_at) > now && hidden.indexOf(a.id) === -1).slice(0, 3);
    bar.innerHTML = shown.map((a) => '<div class="ann ann-' + esc(a.tone) + '" role="' + (a.tone === 'critical' ? 'alert' : 'status') + '">'
      + '<span class="ann-ico">' + icon(toneIcon(a.tone)) + '</span><p>' + esc(a.message) + '</p><small>' + esc(untilLabel(a.expires_at)) + '</small>'
      + '<button type="button" class="ann-x" data-ann-hide="' + esc(a.id) + '" aria-label="' + esc(tr('Ocultar aviso')) + '" title="' + esc(tr('Ocultar aviso')) + '">' + icon('x') + '</button></div>').join('');
  }

  function formHtml() {
    return '<form class="form ann-form" data-ann-form>'
      + '<label>' + esc(tr('Mensagem')) + '<textarea name="message" required maxlength="' + MAX_LEN + '" placeholder="' + esc(tr('Ex.: Sintel fora do ar hoje. Use o e-mail para receber os EDIs.')) + '"></textarea><small class="cm-fields-hint" data-ann-count>0 / ' + MAX_LEN + '</small></label>'
      + '<div class="form-row"><label>' + esc(tr('Tipo')) + '<select name="tone">' + TONES.map(([k, , l]) => '<option value="' + k + '">' + esc(tr(l)) + '</option>').join('') + '</select></label>'
      + '<label>' + esc(tr('Mostrar por')) + '<select name="duration">' + DURATIONS.map(([k, l]) => '<option value="' + k + '">' + esc(tr(l)) + '</option>').join('') + '</select></label></div>'
      + '<p class="form-error" data-ann-error hidden></p>'
      + '<div class="dialog-actions"><button type="submit" class="btn primary">' + icon('bell') + esc(tr('Publicar para todos')) + '</button></div></form>';
  }

  function listHtml() {
    if (!items.length) return '<div class="alerts-empty">' + icon('check') + '<b>' + esc(tr('Nenhum aviso ativo')) + '</b><small>' + esc(tr('Os avisos publicados aparecem no topo para toda a equipe.')) + '</small></div>';
    return '<ul class="ann-list">' + items.map((a) => '<li class="ann ann-' + esc(a.tone) + '"><span class="ann-ico">' + icon(toneIcon(a.tone)) + '</span><p>' + esc(a.message) + '<small>' + esc(untilLabel(a.expires_at)) + '</small></p>'
      + '<button type="button" class="btn btn-danger-soft" data-ann-remove="' + esc(a.id) + '">' + esc(tr('Remover')) + '</button></li>').join('') + '</ul>';
  }

  function drawSheet() {
    sheet.setBody(formHtml() + '<h3 class="ann-sub">' + esc(tr('Avisos ativos')) + '</h3>' + listHtml());
    bindForm();
  }

  function bindForm() {
    const form = document.querySelector('[data-ann-form]');
    if (!form) return;
    const msg = form.elements.namedItem('message');
    const count = form.querySelector('[data-ann-count]');
    msg.addEventListener('input', () => { count.textContent = msg.value.length + ' / ' + MAX_LEN; });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const message = msg.value.trim();
      const err = form.querySelector('[data-ann-error]');
      if (!message) { err.textContent = tr('Escreva a mensagem do aviso.'); err.hidden = false; return; }
      const btn = form.querySelector('[type="submit"]');
      btn.disabled = true;
      createAnnouncement({ message: message.slice(0, MAX_LEN), tone: form.elements.namedItem('tone').value, expires_at: expiryFrom(form.elements.namedItem('duration').value) })
        .then((a) => { items = [a, ...items]; drawBar(); drawSheet(); showToast(tr('Aviso publicado para toda a equipe.')); if (onChange) onChange(); })
        .catch((cause) => { console.error('announcement create failed', cause); btn.disabled = false; err.textContent = tr('Não foi possível publicar o aviso. Tente novamente.'); err.hidden = false; });
    });
  }

  function open() {
    sheet.open({
      ico: 'bell', title: tr('Avisos do time'), sub: tr('Publique um recado que aparece no topo da Control Tower para todos.'), body: '',
      onClick(e) {
        const b = e.target.closest('[data-ann-remove]');
        if (!b) return;
        b.disabled = true;
        const id = b.getAttribute('data-ann-remove');
        removeAnnouncement(id)
          .then(() => { items = items.filter((a) => a.id !== id); drawBar(); drawSheet(); showToast(tr('Aviso removido.')); if (onChange) onChange(); })
          .catch((cause) => { console.error('announcement remove failed', cause); b.disabled = false; showToast(tr('Não foi possível remover o aviso. Tente novamente.'), true); });
      },
    });
    drawSheet();
  }

  function refresh() {
    return fetchAnnouncements()
      .then((list) => { items = list; saveHidden(); drawBar(); if (onChange) onChange(); })
      .catch((cause) => { console.error('announcements load failed', cause); });
  }

  bar.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ann-hide]');
    if (!b) return;
    hidden.push(b.getAttribute('data-ann-hide'));
    saveHidden();
    drawBar();
  });
  setInterval(() => { if (!document.hidden) refresh(); }, REFRESH_MS);
  refresh();

  return { open, refresh, active: () => items.filter((a) => Date.parse(a.expires_at) > Date.now()) };
}
