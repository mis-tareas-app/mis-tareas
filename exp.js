'use strict';
/* ===== Listas de expedientes (grupo con exp:true): ID, apellidos, nombre, actuación, entrada, salida, observaciones ===== */
const isExp = l => { const g = l && groups().find(g => g.id === lgOf(l.id)); return !!g && (!!g.exp || /^escr\/recla/i.test(g.name.trim())); };
const EXP0 = Object.freeze({ id: '', ape: '', nom: '', act: '', nrec: '', proc: '', tipo: '', asunto: '', organo: '', estado: '', notif: '', plazo: '', sentido: '' });
const ESTADOS = ['Recibido', 'Alegaciones', 'Expediente remitido', 'Vista o juicio', 'Sentencia', 'Ejecución', 'Archivado'];
const SENTIDOS = ['Estimado', 'Desestimado', 'Estimado parcialmente', 'Inadmitido', 'Desistido'];
// [clave, etiqueta, tipo, opciones]
const XF = [['id', 'ID'], ['nrec', 'Nº recurso'], ['ape', 'Apellidos'], ['nom', 'Nombre'], ['proc', 'Procedimiento'], ['tipo', 'Tipo'], ['asunto', 'Asunto'],
  ['organo', 'Órgano'], ['estado', 'Estado del procedimiento', 'sel', ESTADOS], ['notif', 'Fecha de notificación', 'date'], ['plazo', 'Plazo límite', 'date'], ['sentido', 'Sentido de la resolución', 'sel', SENTIDOS]];
const XT = ['proc', 'tipo', 'asunto'];
const expFields = () => XF;
const expOf = t => t.exp || EXP0;
function expTitle(t) {
  const x = expOf(t), nm = [(x.ape || '').trim().toUpperCase(), (x.nom || '').trim()].filter(Boolean).join(', ');
  const rest = XT.map(k => (x[k] || '').trim());
  return [(x.id || '').trim(), (x.nrec || '').trim(), nm, ...rest].filter(Boolean).join(' · ') || 'Nuevo expediente';
}
function expSet(t, k, v) { t.exp ||= { ...EXP0 }; t.exp[k] = v; t.title = expTitle(t); }
function expForm(t) {
  if (!isExp(L(t.listId))) return '';
  const x = expOf(t), fl = expFields(L(t.listId)), sug = k => [...new Set(S.tasks.filter(y => y.exp && y.exp[k] && L(y.listId) && expFields(L(y.listId)) === fl).map(y => y.exp[k]))].sort();
  const f = ([k, lb, ty, op]) => { if (ty === 'sel') return `<label class="xl">${lb}<select data-f="x_${k}"><option value=""></option>${op.map(o => `<option ${x[k] === o ? 'selected' : ''}>${o}</option>`).join('')}</select></label>`;
    if (ty === 'date') return `<label class="xl">${lb}<input type="date" data-f="x_${k}" value="${esc(x[k] || '')}"></label>`;
    const dl = ['proc', 'tipo', 'organo'].includes(k); return `<label class="xl">${lb}<input type="text" data-f="x_${k}" value="${esc(x[k] || '')}" ${dl ? `list="xs_${k}" autocomplete="off"` : ''}></label>${dl ? `<datalist id="xs_${k}">${sug(k).map(a => `<option value="${esc(a)}">`).join('')}</datalist>` : ''}`; };
  return `<div class="dsec xf"><div class="xfh">📁 Expediente</div><div class="xgrid">
    ${fl.map(f).join('')}
    <label class="xl">Fecha de entrada<input type="date" data-f="start" value="${esc(t.start || '')}"></label>
    <label class="xl">Fecha de salida<input type="date" data-f="due" value="${esc(t.due || '')}"></label>
    <label class="xl xw">Observaciones<textarea data-f="note" rows="3">${esc(t.note)}</textarea></label></div></div>`;
}
function expTable(list, active, done) {
  const fl = expFields(list), tr = t => { const x = expOf(t), late = t.due && !t.done && t.due < today(), pl = x.plazo && !t.done ? (x.plazo < today() ? 'over' : dayDiff(x.plazo, today()) <= 7 ? 'soon' : '') : '';
    return `<tr class="task ${t.done ? 'done' : ''} ${ui.sel === t.id ? 'sel' : ''}" data-id="${t.id}"><td class="xc"><button class="chk" data-act="toggle" aria-label="Completar">✓</button></td>
      ${fl.map(([k, , ty], i) => `<td data-act="open" class="${k === 'plazo' ? pl : ''}">${i ? esc(ty === 'date' && x[k] ? fmtDate(x[k]) : x[k] || '') : `<b>${esc(x[k] || '')}</b>`}${i === fl.length - 1 && !fl.some(([k2]) => x[k2]) ? `<i class="hint">${esc(t.title)}</i>` : ''}</td>`).join('')}
      <td data-act="open">${t.start ? fmtDate(t.start) : ''}</td><td data-act="open" class="${late ? 'over' : ''}">${t.due ? fmtDate(t.due) : ''}</td><td data-act="open" class="xo">${esc((t.note || '').slice(0, 90))}${t.wait && !t.done ? ` <span class="waitc">⏸ ${esc(t.wait)}</span>` : ''}${chatCount?.(t.id) ? ` <span class="waitc">💬 ${chatCount(t.id)}</span>` : ''}</td></tr>`; };
  const head = `<thead><tr><th></th>${fl.map(f => `<th>${f[1]}</th>`).join('')}<th>Entrada</th><th>Salida</th><th>Observaciones</th></tr></thead>`;
  return `<div class="xbar noprint"><button class="pill" data-act="expNew" data-l="${list.id}">＋ Nuevo expediente</button><span class="hint">${active.length} abiertos · ${done.length} cerrados</span></div>
    <div class="tw xwrap"><table class="xtb">${head}<tbody>${active.map(tr).join('')}${done.length ? `<tr class="xsep"><td colspan="${fl.length + 4}">Completados (${done.length})</td></tr>${done.map(tr).join('')}` : ''}</tbody></table></div>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act="expNew"]'); if (!b) return;
  const t = baseTask({ listId: b.dataset.l, title: 'Nuevo expediente', start: today() }); t.exp = { ...EXP0 };
  S.tasks.push(t); save(); ui.sel = t.id; render(); setTimeout(() => document.querySelector('#detail [data-f="x_id"]')?.focus(), 50);
});
