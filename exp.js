'use strict';
/* ===== Listas de expedientes (grupo con exp:true): ID, apellidos, nombre, actuación, entrada, salida, observaciones ===== */
const isExp = l => !!l && !!groups().find(g => g.id === lgOf(l.id))?.exp;
const EXP0 = Object.freeze({ id: '', ape: '', nom: '', act: '' });
const expOf = t => t.exp || EXP0;
function expTitle(t) {
  const x = expOf(t), nm = [x.ape.trim().toUpperCase(), x.nom.trim()].filter(Boolean).join(', ');
  return [x.id.trim(), nm, x.act.trim()].filter(Boolean).join(' · ') || 'Nuevo expediente';
}
function expSet(t, k, v) { t.exp ||= { ...EXP0 }; t.exp[k] = v; t.title = expTitle(t); }
function expForm(t) {
  if (!isExp(L(t.listId))) return '';
  const x = expOf(t), acts = [...new Set(S.tasks.filter(y => y.exp && y.exp.act && isExp(L(y.listId))).map(y => y.exp.act))].sort();
  const f = (k, lb, extra = '') => `<label class="xl">${lb}<input type="text" data-f="x_${k}" value="${esc(x[k] || '')}" ${extra}></label>`;
  return `<div class="dsec xf"><div class="xfh">📁 Expediente</div><div class="xgrid">
    ${f('id', 'ID')}${f('ape', 'Apellidos')}${f('nom', 'Nombre')}${f('act', 'Actuación', 'list="xact" autocomplete="off"')}<datalist id="xact">${acts.map(a => `<option value="${esc(a)}">`).join('')}</datalist>
    <label class="xl">Fecha de entrada<input type="date" data-f="start" value="${esc(t.start || '')}"></label>
    <label class="xl">Fecha de salida<input type="date" data-f="due" value="${esc(t.due || '')}"></label>
    <label class="xl xw">Observaciones<textarea data-f="note" rows="3">${esc(t.note)}</textarea></label></div></div>`;
}
function expTable(list, active, done) {
  const tr = t => { const x = expOf(t), late = t.due && !t.done && t.due < today();
    return `<tr class="task ${t.done ? 'done' : ''} ${ui.sel === t.id ? 'sel' : ''}" data-id="${t.id}"><td class="xc"><button class="chk" data-act="toggle" aria-label="Completar">✓</button></td>
      <td data-act="open"><b>${esc(x.id)}</b></td><td data-act="open">${esc(x.ape)}</td><td data-act="open">${esc(x.nom)}</td><td data-act="open">${esc(x.act)}${x.id || x.ape || x.nom || x.act ? '' : `<i class="hint">${esc(t.title)}</i>`}</td>
      <td data-act="open">${t.start ? fmtDate(t.start) : ''}</td><td data-act="open" class="${late ? 'over' : ''}">${t.due ? fmtDate(t.due) : ''}</td><td data-act="open" class="xo">${esc((t.note || '').slice(0, 90))}${t.wait && !t.done ? ` <span class="waitc">⏸ ${esc(t.wait)}</span>` : ''}${chatCount?.(t.id) ? ` <span class="waitc">💬 ${chatCount(t.id)}</span>` : ''}</td></tr>`; };
  const head = '<thead><tr><th></th><th>ID</th><th>Apellidos</th><th>Nombre</th><th>Actuación</th><th>Entrada</th><th>Salida</th><th>Observaciones</th></tr></thead>';
  return `<div class="xbar noprint"><button class="pill" data-act="expNew" data-l="${list.id}">＋ Nuevo expediente</button><span class="hint">${active.length} abiertos · ${done.length} cerrados</span></div>
    <div class="tw xwrap"><table class="xtb">${head}<tbody>${active.map(tr).join('')}${done.length ? `<tr class="xsep"><td colspan="8">Completados (${done.length})</td></tr>${done.map(tr).join('')}` : ''}</tbody></table></div>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act="expNew"]'); if (!b) return;
  const t = baseTask({ listId: b.dataset.l, title: 'Nuevo expediente', start: today() }); t.exp = { id: '', ape: '', nom: '', act: '' };
  S.tasks.push(t); save(); ui.sel = t.id; render(); setTimeout(() => document.querySelector('#detail [data-f="x_id"]')?.focus(), 50);
});
