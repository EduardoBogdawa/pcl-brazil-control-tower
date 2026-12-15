import { tr } from '@/control-tower/i18n';
import { icon } from '@/control-tower/icons.js';
import { fetchAgenda, addAgendaItem, removeAgendaItem } from '@/control-tower/store';
import { openLayer } from '@/control-tower/dialogs.js';

// weekday follows the whiteboard order: 1 = segunda ... 7 = domingo.
const DAYS = [
  { n: 1, short: 'Seg', long: 'Segunda' }, { n: 2, short: 'Ter', long: 'Terça' }, { n: 3, short: 'Qua', long: 'Quarta' },
  { n: 4, short: 'Qui', long: 'Quinta' }, { n: 5, short: 'Sex', long: 'Sexta' }, { n: 6, short: 'Sáb', long: 'Sábado' }, { n: 7, short: 'Dom', long: 'Domingo' },
];

function todayWeekday() {
  const d = new Date().getDay();
  return d === 0 ? 7 : d;
}

export function createWeeklyAgenda({ esc, showToast, onChange }) {
  let items = null;
  let loadFailed = false;
  let loading = false;
  const modal = document.getElementById('agendaModal');
  const board = document.getElementById('agendaBoard');

  function load() {
    if (loading) return;
    loading = true;
    loadFailed = false;
    fetchAgenda().then((rows) => { items = rows; draw(); onChange(); })
      .catch(() => { loadFailed = true; draw(); onChange(); })
      .finally(() => { loading = false; });
  }

  function dayItems(n) {
    return (items || []).filter((x) => x.weekday === n).sort((a, b) => a.position - b.position);
  }

  function draw() {
    if (!modal.classList.contains('on')) return;
    if (loadFailed) { board.innerHTML = '<div class="load-state error"><span>' + esc(tr('Não foi possível carregar a agenda.')) + '</span><button type="button" class="btn" data-agenda-retry>' + esc(tr('Tentar novamente')) + '</button></div>'; return; }
    if (!items) { board.innerHTML = '<div class="load-state">' + esc(tr('Carregando agenda...')) + '</div>'; return; }
    const today = todayWeekday();
    board.innerHTML = DAYS.map((d) => {
      const list = dayItems(d.n);
      return '<section class="agenda-day' + (d.n === today ? ' today' : '') + (d.n > 5 ? ' weekend' : '') + '" aria-label="' + esc(tr(d.long)) + '">'
        + '<header><b>' + esc(tr(d.short)) + '</b>' + (d.n === today ? '<span class="agenda-today">' + esc(tr('Hoje')) + '</span>' : '') + '<small>' + list.length + '</small></header>'
        + '<ul>' + (list.length ? list.map((x) => '<li><span class="today-dot"></span><span class="agenda-txt">' + esc(x.title) + '</span><button type="button" class="agenda-del" data-agenda-del="' + esc(x.id) + '" aria-label="' + esc(tr('Remover {0}', x.title)) + '" title="' + esc(tr('Remover')) + '">' + icon('x') + '</button></li>').join('') : '<li class="agenda-empty">' + esc(tr('Sem itens')) + '</li>') + '</ul>'
        + '<form class="agenda-add" data-agenda-day="' + d.n + '"><label class="sr-only" for="agendaNew' + d.n + '">' + esc(tr('Novo item para {0}', tr(d.long))) + '</label><input id="agendaNew' + d.n + '" maxlength="80" autocomplete="off" placeholder="' + esc(tr('Adicionar item')) + '"><button type="submit" aria-label="' + esc(tr('Adicionar')) + '">' + icon('plus') + '</button></form>'
        + '</section>';
    }).join('');
  }

  board.addEventListener('submit', (e) => {
    const f = e.target.closest('[data-agenda-day]');
    if (!f) return;
    e.preventDefault();
    const input = f.querySelector('input');
    const title = input.value.trim();
    if (!title) { input.focus(); return; }
    const weekday = Number(f.getAttribute('data-agenda-day'));
    const list = dayItems(weekday);
    const btn = f.querySelector('button');
    btn.disabled = true;
    addAgendaItem({ weekday, title: title.slice(0, 80), position: list.length ? list[list.length - 1].position + 1 : 1 })
      .then((saved) => { items = items.concat(saved); draw(); onChange(); const again = document.getElementById('agendaNew' + weekday); if (again) again.focus(); })
      .catch(() => { showToast(tr('Não foi possível salvar o item.'), true); btn.disabled = false; });
  });

  function confirmRow(b) {
    board.querySelectorAll('.agenda-confirm').forEach(cancelRow);
    const li = b.closest('li');
    const id = b.getAttribute('data-agenda-del');
    const item = (items || []).find((x) => x.id === id);
    li.classList.add('confirming');
    b.hidden = true;
    const box = document.createElement('span');
    box.className = 'agenda-confirm';
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', tr('Excluir "{0}"?', item ? item.title : ''));
    box.innerHTML = '<span>' + esc(tr('Excluir?')) + '</span><button type="button" class="agenda-yes" data-agenda-yes="' + esc(id) + '">' + esc(tr('Excluir')) + '</button><button type="button" class="agenda-no" data-agenda-no>' + esc(tr('Cancelar')) + '</button>';
    li.appendChild(box);
    box.querySelector('[data-agenda-no]').focus();
  }

  function cancelRow(box) {
    const li = box.closest('li');
    box.remove();
    if (!li) return;
    li.classList.remove('confirming');
    const x = li.querySelector('[data-agenda-del]');
    if (x) { x.hidden = false; return x; }
    return null;
  }

  board.addEventListener('click', (e) => {
    if (e.target.closest('[data-agenda-retry]')) { load(); draw(); return; }
    const del = e.target.closest('[data-agenda-del]');
    if (del) { confirmRow(del); return; }
    const no = e.target.closest('[data-agenda-no]');
    if (no) { const x = cancelRow(no.closest('.agenda-confirm')); if (x) x.focus(); return; }
    const b = e.target.closest('[data-agenda-yes]');
    if (!b) return;
    const id = b.getAttribute('data-agenda-yes');
    b.disabled = true;
    removeAgendaItem(id)
      .then(() => { items = items.filter((x) => x.id !== id); draw(); onChange(); })
      .catch(() => { showToast(tr('Não foi possível remover o item.'), true); b.disabled = false; });
  });

  let closeLayer = null;
  const close = () => { if (closeLayer) closeLayer(); else modal.classList.remove('on'); };
  document.getElementById('agendaClose').onclick = close;
  modal.addEventListener('click', (e) => { if (e.target === modal) close(); });

  return {
    open() {
      modal.classList.add('on');
      if (!items && !loading) load();
      draw();
      if (!closeLayer) closeLayer = openLayer(modal, {
        onEscape: () => { const box = board.querySelector('.agenda-confirm'); if (!box) return close(); const x = cancelRow(box); if (x) x.focus(); },
        onClose: () => { modal.classList.remove('on'); closeLayer = null; } });
    },
    // null while loading (starts a fetch), false if loading failed.
    today() {
      if (loadFailed) return false;
      if (!items) { load(); return null; }
      return dayItems(todayWeekday());
    },
  };
}
