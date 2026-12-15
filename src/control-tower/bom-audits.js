import { supabase } from '@/lib/supabase';
import { text, escapeHtml as esc } from '@/control-tower/category-support.js';

const todayIso = () => {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
};

export function mountBomAudits(root, { confirmAction } = {}) {
  const section = document.createElement('section');
  section.className = 'category-support';
  const results = { ok: text('Sem divergências', 'No discrepancies'), findings: text('Com divergências', 'Discrepancies found'), pending: text('Em análise', 'Under review') };
  section.innerHTML = '<h3>' + text('Histórico de auditorias BOM', 'BOM audit history') + '</h3><p>' + text('Registre auditorias realizadas. Histórico compartilhado com os usuários desta torre.', 'Record completed audits. History is shared with this tower’s users.') + '</p><details class="support-guide"><summary>' + text('Registrar auditoria', 'Record audit') + '</summary><form class="bom-form"><div class="support-fields"><label>' + text('Data realizada', 'Audit date') + '<input name="audit_date" type="date" required max="' + todayIso() + '"></label><label>' + text('Planta / item / escopo', 'Plant / item / scope') + '<input name="scope" required maxlength="160"></label><label>' + text('Auditor responsável', 'Auditor') + '<input name="auditor" required maxlength="100"></label><label>' + text('Participantes (opcional)', 'Participants (optional)') + '<input name="participants" maxlength="600" placeholder="' + text('Nomes separados por vírgula', 'Names separated by commas') + '"></label><label>' + text('Resultado', 'Result') + '<select name="result">' + Object.entries(results).map(([k, v]) => '<option value="' + k + '">' + v + '</option>').join('') + '</select></label></div><label>' + text('Constatações e ações', 'Findings and actions') + '<textarea name="notes" maxlength="2000" rows="3"></textarea></label><button class="btn" type="submit">' + text('Salvar auditoria', 'Save audit') + '</button><button class="btn bom-cancel" type="button" hidden>' + text('Cancelar edição', 'Cancel editing') + '</button></form></details><p class="support-status" role="status"></p><div class="bom-history"></div><button type="button" class="btn bom-refresh">' + text('Atualizar histórico', 'Refresh history') + '</button>';
  root.prepend(section);
  const form = section.querySelector('form'), status = section.querySelector('[role="status"]'), history = section.querySelector('.bom-history'), cancel = section.querySelector('.bom-cancel');
  const guide = section.querySelector('details');
  const dateInput = form.elements.namedItem('audit_date');
  // The page may stay open past midnight, so "today" is re-read whenever the form is used.
  const syncMax = () => { dateInput.max = todayIso(); };
  guide.addEventListener('toggle', () => { if (guide.open) syncMax(); });
  dateInput.addEventListener('focus', syncMax);
  const ask = (title, message, action) => {
    if (typeof confirmAction === 'function') confirmAction(title, message, action);
    else if (window.confirm(message)) action();
  };
  let editingId = null;
  let loadSeq = 0;
  let loaded = false;
  cancel.onclick = () => { editingId = null; form.reset(); cancel.hidden = true; };
  async function load() {
    const seq = ++loadSeq;
    if (loaded) { history.classList.add('bom-loading'); history.setAttribute('aria-busy', 'true'); }
    else history.textContent = text('Carregando auditorias…', 'Loading audits…');
    const done = () => { history.classList.remove('bom-loading'); history.removeAttribute('aria-busy'); };
    try {
      const { data, error } = await supabase.from('bom_audit_records').select('id,audit_date,scope,auditor,participants,result,notes').is('deleted_at', null).order('audit_date', { ascending: false }).order('created_at', { ascending: false }).order('id', { ascending: false });
      if (seq !== loadSeq || !section.isConnected) return;
      done();
      if (error || !Array.isArray(data)) throw error || new Error('Invalid response');
      loaded = true;
      history.innerHTML = data.length ? '<div class="support-table-wrap"><table class="support-table"><caption>' + text('Auditorias realizadas', 'Completed audits') + '</caption><thead><tr>' + [text('Data', 'Date'), text('Escopo', 'Scope'), text('Auditor', 'Auditor'), text('Participantes', 'Participants'), text('Resultado', 'Result'), text('Constatações', 'Findings'), text('Ações', 'Actions')].map((v) => '<th scope="col">' + v + '</th>').join('') + '</tr></thead><tbody>' + data.map((row) => '<tr><td>' + esc(row.audit_date) + '</td><td>' + esc(row.scope) + '</td><td>' + esc(row.auditor) + '</td><td>' + esc(row.participants || '—') + '</td><td>' + esc(results[row.result] || row.result) + '</td><td>' + esc(row.notes) + '</td><td><button type="button" class="btn" data-audit="' + esc(row.id) + '">' + text('Editar', 'Edit') + '</button> <button type="button" class="btn btn-danger-soft" data-audit-delete="' + esc(row.id) + '">' + text('Excluir', 'Delete') + '</button></td></tr>').join('') + '</tbody></table></div>' : '<p>' + text('Nenhuma auditoria registrada. Use Registrar auditoria para começar.', 'No audits recorded. Use Record audit to get started.') + '</p>';
      history.querySelectorAll('[data-audit]').forEach((button) => {
        button.onclick = () => {
          const row = data.find((item) => item.id === button.dataset.audit);
          if (!row) return;
          editingId = row.id;
          ['audit_date', 'scope', 'auditor', 'participants', 'result', 'notes'].forEach((key) => { form.elements.namedItem(key).value = row[key] || ''; });
          guide.open = true;
          syncMax();
          cancel.hidden = false;
          form.elements.namedItem('audit_date').focus();
        };
      });
      history.querySelectorAll('[data-audit-delete]').forEach((button) => {
        button.onclick = () => {
          const row = data.find((item) => item.id === button.dataset.auditDelete);
          if (!row) return;
          ask(text('Excluir auditoria', 'Delete audit'), text('Excluir a auditoria de ', 'Delete the audit for ') + row.scope + ' (' + row.audit_date + ')?', () => remove(row, button));
        };
      });
    } catch {
      if (seq !== loadSeq) return;
      done();
      if (loaded) status.textContent = text('Não foi possível atualizar o histórico. Exibindo a última versão carregada.', 'Unable to refresh history. Showing the last loaded version.');
      else history.textContent = text('Não foi possível carregar o histórico. Tente atualizar.', 'Unable to load history. Try refreshing.');
    }
  }
  async function remove(row, button) {
    button.disabled = true;
    status.textContent = text('Excluindo auditoria…', 'Deleting audit…');
    try {
      const { data: removed, error } = await supabase.from('bom_audit_records').update({ deleted_at: new Date().toISOString() }).eq('id', row.id).is('deleted_at', null).select('id');
      if (error || !removed?.length) throw error || new Error('Not deleted');
      if (editingId === row.id) { editingId = null; form.reset(); cancel.hidden = true; }
      status.textContent = text('Auditoria excluída do histórico.', 'Audit removed from history.');
      await load();
    } catch { status.textContent = text('Não foi possível excluir. Tente novamente.', 'Unable to delete. Try again.'); }
    finally { button.disabled = false; }
  }
  form.onsubmit = async (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form));
    ['scope', 'auditor', 'participants', 'notes'].forEach((key) => { values[key] = values[key].trim(); });
    if (!values.scope || !values.auditor) { status.textContent = text('Preencha escopo e auditor.', 'Enter scope and auditor.'); return; }
    syncMax();
    if (values.audit_date > dateInput.max) { status.textContent = text('A data da auditoria não pode estar no futuro.', 'The audit date cannot be in the future.'); return; }
    const button = form.querySelector('[type="submit"]');
    button.disabled = true;
    status.textContent = text('Salvando…', 'Saving…');
    try {
      const request = editingId ? supabase.from('bom_audit_records').update(values).eq('id', editingId).is('deleted_at', null) : supabase.from('bom_audit_records').insert(values);
      const { data, error } = await request.select('id');
      if (error || !data?.length) throw error || new Error('Not saved');
      editingId = null; form.reset(); cancel.hidden = true;
      status.textContent = text('Auditoria salva.', 'Audit saved.');
      await load();
    } catch { status.textContent = text('Não foi possível salvar. Confira os campos e tente novamente.', 'Unable to save. Check the fields and try again.'); }
    finally { button.disabled = false; }
  };
  section.querySelector('.bom-refresh').onclick = load;
  load();
}
