'use strict';
/* ===== Listas de expedientes (grupo ESCR/RECLA/REC): ficha, tabla con orden/filtros/columnas, edición en la tabla, exportar, duplicar ===== */
const isExp = l => { const g = l && groups().find(g => g.id === lgOf(l.id)); return !!g && (!!g.exp || /^escr\/recla/i.test(g.name.trim())); };
const EXP0 = Object.freeze({ id: '', ape: '', nom: '', act: '', nrec: '', proc: '', tipo: '', asunto: '', organo: '', estado: '', notif: '', plazo: '', sentido: '', actserv: '', proxima: '', vista: '', carpeta: '' });
const ESTADOS = ['Recibido', 'Alegaciones', 'Expediente remitido', 'Vista o juicio', 'Sentencia', 'Ejecución', 'Archivado'];
const SENTIDOS = ['Estimado', 'Desestimado', 'Estimado parcialmente', 'Inadmitido', 'Desistido'];
// [clave, etiqueta, tipo, opciones]
const XF = [['id', 'ID'], ['nrec', 'Nº recurso'], ['ape', 'Apellidos'], ['nom', 'Nombre'], ['proc', 'Procedimiento'], ['tipo', 'Tipo'], ['asunto', 'Asunto'],
  ['organo', 'Órgano'], ['estado', 'Estado del procedimiento', 'sel', ESTADOS], ['notif', 'Fecha de notificación', 'date'], ['plazo', 'Plazo límite', 'date'], ['sentido', 'Sentido de la resolución', 'sel', SENTIDOS],
  ['actserv', 'Actuación del servicio'], ['proxima', 'Próxima acción'], ['vista', 'Fecha de vista o señalamiento', 'date'], ['carpeta', 'Carpeta de documentos (enlace)']];
const XT = ['proc', 'tipo', 'asunto'];
const expFields = () => XF;
const expOf = t => t.exp || EXP0;
function expTitle(t) {
  const x = expOf(t), nm = [(x.ape || '').trim().toUpperCase(), (x.nom || '').trim()].filter(Boolean).join(', ');
  return [(x.id || '').trim(), (x.nrec || '').trim(), nm, ...XT.map(k => (x[k] || '').trim())].filter(Boolean).join(' · ') || 'Nuevo expediente';
}
function expSet(t, k, v) { t.exp ||= { ...EXP0 }; t.exp[k] = v; t.title = expTitle(t); if (k === 'estado') xCloseWarn(t); if (k === 'proxima') t.exp.proxAt = today(); if (k === 'prev') setTimeout(() => { if (typeof renderDetail === 'function') renderDetail(); }, 0); if (k === 'id' || k === 'nrec') { clearTimeout(expSet.tm); expSet.tm = setTimeout(() => xDupWarn(t, k), 1200); } }
function xCloseWarn(t) {
  const x = t.exp || {}; if (!['Sentencia', 'Archivado'].includes(x.estado)) return;
  const f = [!x.sentido && 'Sentido de la resolución', !x.actserv && 'Actuación del servicio'].filter(Boolean);
  if (f.length) toast('⚠ «' + x.estado + '» sin completar: falta ' + f.join(' y '));
}
const expTasks = () => S.tasks.filter(t => isExp(L(t.listId)));
const xPlazoCls = t => { const p = expOf(t).plazo; return p && !t.done ? (p < today() ? 'over' : dayDiff(p, today()) <= 7 ? 'soon' : '') : ''; };

function expForm(t) {
  if (!isExp(L(t.listId))) return '';
  const x = expOf(t), sug = k => [...new Set(expTasks().filter(y => y.exp && y.exp[k]).map(y => y.exp[k]))].sort();
  const f = ([k, lb, ty, op]) => { if (ty === 'sel') return `<label class="xl">${lb}<select data-f="x_${k}"><option value=""></option>${op.map(o => `<option ${x[k] === o ? 'selected' : ''}>${o}</option>`).join('')}</select></label>`;
    if (ty === 'date') return `<label class="xl">${lb}<input type="date" data-f="x_${k}" value="${esc(x[k] || '')}"></label>`;
    const dl = ['proc', 'tipo', 'organo', 'actserv'].includes(k); return `<label class="xl">${lb}<input type="text" data-f="x_${k}" value="${esc(x[k] || '')}" ${dl ? `list="xs_${k}" autocomplete="off"` : ''}></label>${dl ? `<datalist id="xs_${k}">${sug(k).map(a => `<option value="${esc(a)}">`).join('')}</datalist>` : ''}`; };
  const fx = Object.fromEntries(XF.map(a => [a[0], a]));
  const fld = k => k === '@start' ? `<label class="xl">Fecha de entrada<input type="date" data-f="start" value="${esc(t.start || '')}"></label>` : k === '@due' ? `<label class="xl">Fecha de salida<input type="date" data-f="due" value="${esc(t.due || '')}"></label>` : k === '@prev' ? xPrevSel(t) : f(fx[k]);
  const G = [['ident', '🪪 Identificación', ['id', 'nrec', 'ape', 'nom']], ['proc', '⚖️ Procedimiento', ['@prev', 'proc', 'tipo', 'asunto', 'organo', 'estado']], ['fech', '📅 Plazos y fechas', ['notif', 'plazo', 'vista', '@start', '@due', 'proxima']], ['res', '📌 Resolución y seguimiento', ['sentido', 'actserv', 'carpeta']]];
  const shut = xShut();
  const sec = ([id, lb, ks]) => `<details class="xsec" data-sec="${id}" ${shut.includes(id) ? '' : 'open'}><summary>${lb}</summary><div class="xgrid">${ks.map(fld).join('')}</div></details>`;
  return `<div class="dsec xf"><div class="xfh">📁 Expediente</div>
    ${G.map(sec).join('')}
    <div class="xgrid"><label class="xl xw">Observaciones<textarea data-f="note" rows="3">${esc(t.note)}</textarea></label></div>
    ${xTimeline(t)}${xChain(t)}${xLog(t)}${xLinked(t)}${xHist(t)}
    <div class="xacts">${/^https?:\/\//i.test(x.carpeta || '') ? `<a class="pill" href="${esc(x.carpeta)}" target="_blank" rel="noopener">📂 Abrir carpeta</a>` : ''}<button class="pill" data-act="expNext" data-id="${t.id}">➡ Crear siguiente fase</button><button class="pill" data-act="expDup" data-id="${t.id}">⧉ Duplicar expediente</button><button class="pill" data-act="expFicha" data-id="${t.id}">🖨 Ficha PDF</button><button class="pill" data-act="expDoc" data-k="alegaciones" data-id="${t.id}">📝 Word: Alegaciones</button><button class="pill" data-act="expDoc" data-k="remision" data-id="${t.id}">📝 Word: Remisión</button><button class="pill" data-act="expDoc" data-k="informe" data-id="${t.id}">📝 Word: Informe</button><button class="pill" data-act="expCompleto" data-id="${t.id}">📦 Expediente completo (Word)</button></div></div>`;
}
const xShut = () => { try { return JSON.parse(localStorage.getItem('mt_xsec') || '[]'); } catch { return []; } };
document.addEventListener('toggle', e => {
  const d = e.target; if (!d.classList?.contains('xsec')) return;
  const a = xShut().filter(k => k !== d.dataset.sec); if (!d.open) a.push(d.dataset.sec); localStorage.setItem('mt_xsec', JSON.stringify(a));
}, true);

/* ---- tabla ---- */
const xs = () => (ui.xs ||= { sort: '', dir: 1, q: '', estado: '', sentido: '', all: false, sel: [] });
const xHidden = () => { try { return JSON.parse(localStorage.getItem('mt_xhide') || '[]'); } catch { return []; } };
const XSHORT = { estado: 'Estado', sentido: 'Sentido', notif: 'Notificación', vista: 'Vista', carpeta: 'Carpeta', actserv: 'Act. servicio', proxima: 'Próx. acción' };
const xCols = all => [...(all ? [['_l', 'Lista']] : []), ...XF.map(f => [f[0], XSHORT[f[0]] || f[1], f[2], f[3]]), ['start', 'Entrada', 'date'], ['due', 'Salida', 'date'], ['note', 'Observaciones']];
const xVal = (t, k) => k === '_l' ? (L(t.listId)?.name || '') : k === 'start' ? t.start || '' : k === 'due' ? t.due || '' : k === 'note' ? t.note || '' : expOf(t)[k] || '';
function xRows(list, active, done) {
  const s = xs(), q = s.q.trim().toLowerCase();
  let A = active, D = done;
  if (s.all) { const g = lgOf(list.id), ts = S.tasks.filter(t => L(t.listId) && lgOf(t.listId) === g); A = ts.filter(t => !t.done); D = ts.filter(t => t.done); }
  const t0 = today(), keep = t => (!s.pl7 || (expOf(t).plazo && dayDiff(expOf(t).plazo, t0) <= 7)) && (!s.noest || !expOf(t).estado) && (!s.estado || expOf(t).estado === s.estado) && (!s.sentido || expOf(t).sentido === s.sentido) && (!q || [t.title, t.note, ...Object.values(expOf(t))].join(' ').toLowerCase().includes(q));
  const srt = a => s.sort ? [...a].sort((p, r) => String(xVal(p, s.sort)).localeCompare(String(xVal(r, s.sort)), 'es', { numeric: true }) * s.dir) : a;
  return [srt(A.filter(keep)), srt(D.filter(keep))];
}
function expTable(list, active, done) {
  const s = xs(), hid = xHidden(), allc = xCols(s.all), cols = allc.filter(c => !hid.includes(c[0]));
  const [A, D] = xRows(list, active, done);
  const cell = (t, [k, , ty, op]) => {
    const v = xVal(t, k), x = expOf(t);
    if (['estado', 'sentido'].includes(k)) return `<td class="xin"><select data-xi="${k}" data-id="${t.id}"><option value=""></option>${op.map(o => `<option ${v === o ? 'selected' : ''}>${o}</option>`).join('')}</select></td>`;
    if (k === 'plazo') return `<td class="xin ${xPlazoCls(t)}"><input type="date" data-xi="plazo" data-id="${t.id}" value="${esc(v)}"></td>`;
    if (k === 'note') return `<td data-act="open" class="xo">${esc(v.slice(0, 90))}${t.wait && !t.done ? ` <span class="waitc">⏸ ${esc(t.wait)}</span>` : ''}${chatCount?.(t.id) ? ` <span class="waitc">💬 ${chatCount(t.id)}</span>` : ''}</td>`;
    if (k === 'carpeta') return `<td>${/^https?:\/\//i.test(v) ? `<a href="${esc(v)}" target="_blank" rel="noopener">📂</a>` : esc(v)}</td>`;
    const late = k === 'due' && v && !t.done && v < today(), vv = ty === 'date' && v ? fmtDate(v) : v;
    return `<td data-act="open" class="${late ? 'over' : ''}">${k === 'id' ? `<b>${esc(vv)}</b>` : esc(vv)}${k === cols[0][0] && !Object.values(x).some(Boolean) ? `<i class="hint">${esc(t.title)}</i>` : ''}</td>`;
  };
  const tr = t => `<tr class="task ${t.done ? 'done' : ''} ${xPlazoCls(t) === 'over' ? 'xover' : ''} ${ui.sel === t.id ? 'sel' : ''}" data-id="${t.id}"><td class="xc"><input type="checkbox" data-xsel="${t.id}" ${(s.sel || []).includes(t.id) ? 'checked' : ''} aria-label="Seleccionar"></td><td class="xc"><button class="chk" data-act="toggle" aria-label="Completar">✓</button></td>${cols.map(c => cell(t, c).replace('<td', `<td data-k="${c[0]}" data-l="${esc(c[1])}"`)).join('')}</tr>`;
  const th = c => `<th class="xs ${s.sort === c[0] ? 'on' : ''}" data-act="xsort" data-k="${c[0]}" title="Ordenar">${c[1]}${s.sort === c[0] ? (s.dir > 0 ? ' ▲' : ' ▼') : ''}</th>`;
  const opt = (arr, cur) => `<option value="">Todos</option>${arr.map(o => `<option ${cur === o ? 'selected' : ''}>${o}</option>`).join('')}`;
  return `<div class="xbar noprint"><button class="pill" data-act="expNew" data-l="${list.id}">＋ Nuevo expediente</button>
    <input id="xq" type="search" placeholder="Buscar ID, apellidos, nº recurso…" value="${esc(s.q)}">
    <label>Estado <select id="xe">${opt(ESTADOS, s.estado)}</select></label><label>Sentido <select id="xsn">${opt(SENTIDOS, s.sentido)}</select></label>
    <label>Vista <select id="xview"><option value="">—</option><optgroup label="Predefinidas"><option value="pre:p7" ${s.view === 'pre:p7' ? 'selected' : ''}>Plazo en 7 días o vencido</option><option value="pre:noest" ${s.view === 'pre:noest' ? 'selected' : ''}>Sin estado</option><option value="pre:sent" ${s.view === 'pre:sent' ? 'selected' : ''}>Pendientes de sentencia</option></optgroup>${xViews().length ? `<optgroup label="Mis vistas">${xViews().map((v, i) => `<option value="usr:${i}" ${s.view === 'usr:' + i ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</optgroup>` : ''}</select></label><button class="pill" data-act="xvsave" title="Guardar los filtros actuales">＋ Guardar vista</button>${(s.view || '').startsWith('usr:') ? '<button class="pill" data-act="xvdel">Borrar vista</button>' : ''}
    <label class="xchk"><input type="checkbox" id="xall" ${s.all ? 'checked' : ''}> Todo el grupo</label>
    <details class="xcol"><summary class="pill">Columnas</summary><div>${allc.map(c => `<label><input type="checkbox" data-xcol="${c[0]}" ${hid.includes(c[0]) ? '' : 'checked'}> ${c[1]}</label>`).join('')}</div></details>
    <button class="pill" data-act="xcsv" title="Se abre en Excel">⇩ Excel</button><button class="pill" data-act="ximp" title="Importar un CSV (Excel guardado como CSV)">⇧ Importar</button><input type="file" id="ximpf" accept=".csv,text/csv" hidden><button class="pill" data-act="xprint">🖨 PDF / imprimir</button><button class="pill" data-act="xics" title="Plazos y vistas para importar en Google Calendar">📅 Calendario</button><button class="pill" data-act="xinf" title="Informe imprimible">📊 Informe</button><button class="pill" data-act="xinfmail" title="Enviar el informe a tu correo">✉ Informe</button>${xEmpty().length ? `<button class="pill" data-act="xempty" title="Expedientes sin ningún dato">🧹 Vacíos (${xEmpty().length})</button>` : ''}
    <span class="hint">${A.length} abiertos · ${D.length} cerrados${s.all ? ' del grupo' : ''}</span></div>
    ${(s.sel || []).length ? `<div class="xbulk noprint"><b>${s.sel.length} seleccionados</b>
      <label>Estado <select data-xb="estado"><option value="">—</option>${ESTADOS.map(o => `<option>${o}</option>`).join('')}</select></label>
      <label>Sentido <select data-xb="sentido"><option value="">—</option>${SENTIDOS.map(o => `<option>${o}</option>`).join('')}</select></label>
      <label>Plazo <input type="date" data-xb="plazo"></label><label>Mover a <select data-xb="__move"><option value="">—</option>${S.lists.filter(isExp).map(l => `<option value="${l.id}">${esc(l.name)}</option>`).join('')}</select></label><button class="pill" data-act="xbdone">✓ Completar</button><button class="pill" data-act="xbclr">Quitar selección</button></div>` : ''}
    <div class="tw xwrap"><table class="xtb"><thead><tr><th class="xc"><input type="checkbox" id="xselall" aria-label="Seleccionar todos"></th><th></th>${cols.map(th).join('')}</tr></thead><tbody>${A.map(tr).join('')}${D.length ? `<tr class="xsep"><td colspan="${cols.length + 2}">Completados (${D.length})</td></tr>${D.map(tr).join('')}` : ''}</tbody></table></div>`;
}
function xRerender(focusId) { renderMain(); if (focusId) { const e = document.getElementById(focusId); if (e) { e.focus(); const l = e.value.length; try { e.setSelectionRange(l, l); } catch { } } } }
document.addEventListener('input', e => { if (e.target.id === 'xq') { xs().q = e.target.value; clearTimeout(xs().tm); xs().tm = setTimeout(() => xRerender('xq'), 200); } });
document.addEventListener('change', e => {
  const t0 = e.target;
  if (t0.id === 'xe') { xs().estado = t0.value; xRerender(); }
  else if (t0.id === 'xview') { xApplyView(t0.value); xRerender(); }
  else if (t0.id === 'xsn') { xs().sentido = t0.value; xRerender(); }
  else if (t0.id === 'xall') { xs().all = t0.checked; xRerender(); }
  else if (t0.dataset?.xcol) { const h = xHidden().filter(k => k !== t0.dataset.xcol); if (!t0.checked) h.push(t0.dataset.xcol); localStorage.setItem('mt_xhide', JSON.stringify(h)); renderMain(); const d = document.querySelector('.xcol'); if (d) d.open = true; }
  else if (t0.dataset?.xsel) { const a = xs().sel; const i = a.indexOf(t0.dataset.xsel); if (t0.checked && i < 0) a.push(t0.dataset.xsel); else if (!t0.checked && i >= 0) a.splice(i, 1); xRerender(); }
  else if (t0.id === 'xselall') { xs().sel = t0.checked ? [...document.querySelectorAll('.xtb tr.task')].map(r => r.dataset.id) : []; xRerender(); }
  else if (t0.dataset?.xb === '__move') { if (!t0.value) return; const ts = xs().sel.map(T).filter(Boolean), d = L(t0.value); ts.forEach(t => { t.listId = d.id; }); xs().sel = []; save(); toast('➜ ' + ts.length + ' movidos a ' + d.name); xRerender(); renderSide(); }
  else if (t0.dataset?.xb) { if (!t0.value) return; const ts = xs().sel.map(T).filter(Boolean); ts.forEach(t => expSet(t, t0.dataset.xb, t0.value)); save(); toast('✓ ' + ts.length + ' expedientes actualizados'); xRerender(); }
  else if (t0.dataset?.xi) { const t = T(t0.dataset.id); if (!t) return; expSet(t, t0.dataset.xi, t0.value); save(); xRerender(); }
});
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act="expNew"],[data-act="xsort"],[data-act="xcsv"],[data-act="xprint"],[data-act="expDup"],[data-act="expNext"],[data-act="expFicha"],[data-act="expDoc"],[data-act="expCompleto"],[data-act="xics"],[data-act="xinf"],[data-act="xinfmail"],[data-act="xhist"],[data-act="xempty"],[data-act="ximp"],[data-act="xbdone"],[data-act="xbclr"],[data-act="xvsave"],[data-act="xvdel"],[data-act="xlogAdd"],[data-act="xlogDel"]'); if (!b) return;
  const a = b.dataset.act;
  if (a === 'expNew' && matchMedia('(max-width:700px)').matches) return xQuick(b.dataset.l);
  if (a === 'expNew') {
    const t = baseTask({ listId: b.dataset.l, title: 'Nuevo expediente', start: today() }); t.exp = { ...EXP0 };
    S.tasks.push(t); save(); ui.sel = t.id; render(); setTimeout(() => document.querySelector('#detail [data-f="x_id"]')?.focus(), 50);
  } else if (a === 'xsort') { const s = xs(), k = b.dataset.k; if (s.sort === k) { if (s.dir > 0) s.dir = -1; else { s.sort = ''; s.dir = 1; } } else { s.sort = k; s.dir = 1; } renderMain(); }
  else if (a === 'expDup') {
    const o = T(b.dataset.id); if (!o) return;
    const t = baseTask({ listId: o.listId, title: o.title, start: today() }); t.exp = { ...EXP0, ...o.exp, estado: '', sentido: '', plazo: '', notif: '', vista: '' }; t.title = expTitle(t);
    S.tasks.push(t); save(); ui.sel = t.id; render(); toast('⧉ Expediente duplicado');
  } else if (a === 'xcsv') {
    const s = xs(), list = L(ui.view.replace('list:', '')); if (!list) return;
    const [A, D] = xRows(list, S.tasks.filter(t => t.listId === list.id && !t.done), S.tasks.filter(t => t.listId === list.id && t.done));
    const cols = xCols(s.all), q = v => '"' + String(v ?? '').replace(/"/g, '""').replace(/\r?\n/g, ' ') + '"', dt = ['start', 'due', 'plazo', 'notif', 'vista'];
    const rows = [[...cols.map(c => q(c[1])), q('Completado')].join(';'), ...[...A, ...D].map(t => [...cols.map(c => q(dt.includes(c[0]) && xVal(t, c[0]) ? fmtDate(xVal(t, c[0])) : xVal(t, c[0]))), q(t.done ? 'Sí' : '')].join(';'))];
    const blob = new Blob(['\ufeff' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8' }), a2 = document.createElement('a');
    a2.href = URL.createObjectURL(blob); a2.download = 'expedientes-' + today() + '.csv'; a2.click(); setTimeout(() => URL.revokeObjectURL(a2.href), 2000);
  } else if (a === 'xvsave') { const nm = (prompt('Nombre de la vista:') || '').trim(); if (!nm) return; const s = xs(), v = xViews(); v.push({ name: nm, q: s.q, estado: s.estado, sentido: s.sentido, sort: s.sort, dir: s.dir, all: s.all, pl7: s.pl7, noest: s.noest }); localStorage.setItem('mt_xviews', JSON.stringify(v)); s.view = 'usr:' + (v.length - 1); renderMain(); }
  else if (a === 'xvdel') { const s = xs(), i = +s.view.slice(4), v = xViews(); if (confirm('¿Borrar la vista «' + (v[i]?.name || '') + '»?')) { v.splice(i, 1); localStorage.setItem('mt_xviews', JSON.stringify(v)); s.view = ''; renderMain(); } }
  else if (a === 'xlogAdd') { const t = T(b.dataset.id), d = document.getElementById('xlogd')?.value || today(), x = (document.getElementById('xlogt')?.value || '').trim(); if (!t || !x) return; t.exp ||= { ...EXP0 }; (t.exp.log ||= []).push({ d, t: x }); save(); renderDetail(); }
  else if (a === 'xlogDel') { const t = T(b.dataset.id); if (!t?.exp?.log) return; t.exp.log.splice(+b.dataset.i, 1); save(); renderDetail(); }
  else if (a === 'xbclr') { xs().sel = []; renderMain(); }
  else if (a === 'xbdone') { const ts = xs().sel.map(T).filter(t => t && !t.done); ts.forEach(toggleDone); xs().sel = []; toast('✓ ' + ts.length + ' completados'); renderMain(); }
  else if (a === 'expNext') xNext(T(b.dataset.id));
  else if (a === 'expFicha') xFicha(T(b.dataset.id));
  else if (a === 'expDoc') xDoc(T(b.dataset.id), b.dataset.k);
  else if (a === 'expCompleto') xCompleto(T(b.dataset.id));
  else if (a === 'xics') xIcs();
  else if (a === 'xinf') xInforme(false);
  else if (a === 'xinfmail') xInforme(true);
  else if (a === 'xhist') xHistLoad(b.dataset.id);
  else if (a === 'xempty') {
    const v = xEmpty(); if (!v.length) return;
    if (confirm('Hay ' + v.length + ' expedientes sin ningún dato (sin ID, apellidos, notas, actuaciones ni pasos). ¿Moverlos a la papelera?\n\nSe pueden recuperar durante 30 días.')) { v.forEach(delTask); toast('🧹 ' + v.length + ' a la papelera'); }
  }
  else if (a === 'ximp') { document.getElementById('ximpf')?.click(); }
  else if (a === 'xprint') {
    const st = document.createElement('style'); st.textContent = '@page{size:landscape;margin:10mm}'; document.head.appendChild(st);
    window.addEventListener('afterprint', () => st.remove(), { once: true }); window.print();
  }
});

/* ---- tarjeta del Dashboard ejecutivo: expedientes por estado y plazos ---- */
function expDashCard() {
  const ts = expTasks().filter(t => !t.done); if (!ts.length) return '';
  const t0 = today(), cnt = {}; ts.forEach(t => { const e = expOf(t).estado || 'Sin estado'; cnt[e] = (cnt[e] || 0) + 1; });
  const keys = [...ESTADOS, 'Sin estado'].filter(k => cnt[k]), mx = Math.max(1, ...keys.map(k => cnt[k]));
  const bars = keys.map(k => `<div class="exrow"><div class="exlb"><span>${esc(k)}</span></div>${exBar(cnt[k] / mx * 100, k === 'Sin estado' ? '#94a3b8' : 'var(--viz-s1)', 10)}<div class="exv">${cnt[k]}</div></div>`).join('');
  const pl = ts.filter(t => expOf(t).plazo && dayDiff(expOf(t).plazo, t0) <= 30).sort((a, b) => expOf(a).plazo.localeCompare(expOf(b).plazo));
  const rows = pl.map(t => { const d = dayDiff(expOf(t).plazo, t0), cls = d < 0 ? 'over' : d <= 7 ? 'soon' : '';
    return `<div class="xpl ${cls}" data-act="gOpen" data-l="${t.listId}" data-id="${t.id}"><b>${d < 0 ? 'Vencido hace ' + -d + ' d' : d === 0 ? 'Hoy' : 'en ' + d + ' d'}</b><span>${fmtDate(expOf(t).plazo)}</span><em>${esc(t.title)}</em></div>`; }).join('');
  return exCard('Expedientes y plazos', `${ts.length} abiertos`, `<div class="xdash"><div><h4>Por estado</h4>${bars}</div><div><h4>Plazos de los próximos 30 días</h4>${rows || '<p class="hint">Ningún plazo en los próximos 30 días.</p>'}</div></div>`, 'span3');
}

/* ---- importar expedientes desde CSV (Excel → Guardar como CSV) ---- */
const xNorm = v => String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
function xCsvParse(txt) {
  txt = txt.replace(/^\ufeff/, ''); const first = txt.split(/\r?\n/)[0], d = (first.match(/;/g) || []).length >= (first.match(/,/g) || []).length ? ';' : ',';
  const rows = []; let r = [], c = '', q = false;
  for (let i = 0; i < txt.length; i++) { const ch = txt[i];
    if (q) { if (ch === '"') { if (txt[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; }
    else if (ch === '"') q = true; else if (ch === d) { r.push(c); c = ''; } else if (ch === '\n') { r.push(c); rows.push(r); r = []; c = ''; } else if (ch !== '\r') c += ch; }
  if (c || r.length) { r.push(c); rows.push(r); } return rows.filter(x => x.some(v => v.trim()));
}
const xDate = v => { v = String(v || '').trim(); let m = v.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/); if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; return /^\d{4}-\d\d-\d\d$/.test(v) ? v : ''; };
document.addEventListener('change', async e => {
  if (e.target.id !== 'ximpf' || !e.target.files[0]) return;
  const list = L((ui.view || '').replace('list:', '')); if (!list || !isExp(list)) return;
  const rows = xCsvParse(await e.target.files[0].text()); e.target.value = '';
  if (rows.length < 2) return toast('El archivo no tiene filas.');
  const map = {}; xCols(false).forEach(c => { map[xNorm(c[1])] = c[0]; }); Object.assign(map, { 'n recurso': 'nrec', 'no recurso': 'nrec', 'plazo limite': 'plazo', 'fecha de notificacion': 'notif', 'fecha de vista': 'vista', 'actuacion del servicio': 'actserv', 'estado del procedimiento': 'estado', 'sentido de la resolucion': 'sentido', 'fecha de entrada': 'start', 'fecha de salida': 'due', 'observaciones': 'note' });
  const keys = rows[0].map(h => map[xNorm(h)] || ''), ok = keys.filter(Boolean);
  if (!ok.length) return toast('No reconozco las columnas. Usa la cabecera que sale al exportar a Excel.');
  const body = rows.slice(1);
  if (!confirm(`Importar ${body.length} expedientes en «${list.name}»?\nColumnas reconocidas: ${ok.length} de ${keys.length}.\n${xImpDup(body, keys)}Los datos se guardarán en la nube como el resto de tareas.`)) return;
  body.forEach(r => { const t = baseTask({ listId: list.id, title: 'Nuevo expediente', start: today() }); t.exp = { ...EXP0 };
    keys.forEach((k, i) => { const v = (r[i] || '').trim(); if (!k || !v) return; if (k === 'start' || k === 'due') t[k] = xDate(v) || t[k]; else if (k === 'note') t.note = v; else if (['notif', 'plazo', 'vista'].includes(k)) t.exp[k] = xDate(v); else if (k !== 'completado' && k !== '_l') t.exp[k] = v; });
    t.title = expTitle(t); S.tasks.push(t); });
  save(); renderMain(); toast('⇧ ' + body.length + ' expedientes importados');
});

/* ---- cronología y expedientes vinculados (ficha) ---- */
function xTimeline(t) {
  const x = expOf(t), ev = [['Entrada', t.start], ['Notificación', x.notif], ['Plazo', x.plazo], ['Vista', x.vista], ['Salida', t.due]].filter(e => e[1]).sort((a, b) => a[1].localeCompare(b[1]));
  if (ev.length < 2) return '';
  const t0 = today();
  return `<div class="xtl"><div class="xfh">🕑 Cronología</div><div class="xtl-l">${ev.map(([n, d]) => `<div class="xtl-e ${d <= t0 ? 'past' : ''} ${n === 'Plazo' && !t.done && d < t0 ? 'over' : ''}"><i></i><b>${n}</b><span>${fmtDate(d)}</span></div>`).join('')}</div></div>`;
}
function xLinked(t) {
  const x = expOf(t), k = [x.nrec, x.id].map(v => (v || '').trim().toLowerCase()).filter(Boolean); if (!k.length) return '';
  const rel = expTasks().filter(o => o.id !== t.id && [expOf(o).nrec, expOf(o).id].some(v => v && k.includes(v.trim().toLowerCase())));
  if (!rel.length) return '';
  return `<div class="xtl"><div class="xfh">🔗 Mismo recurso o ID (${rel.length})</div>${rel.map(o => `<div class="xpl" data-act="gOpen" data-l="${o.listId}" data-id="${o.id}"><b>${esc(expOf(o).estado || '—')}</b><span>${esc(L(o.listId)?.name || '')}</span><em>${esc(o.title)}</em></div>`).join('')}</div>`;
}

/* ---- vistas guardadas, actuaciones fechadas y semáforo de plazos ---- */
const xViews = () => { try { return JSON.parse(localStorage.getItem('mt_xviews') || '[]'); } catch { return []; } };
function xApplyView(v) {
  const s = xs(); Object.assign(s, { view: v, q: '', estado: '', sentido: '', sort: '', dir: 1, all: false, pl7: false, noest: false });
  if (v === 'pre:p7') { s.pl7 = true; s.sort = 'plazo'; } else if (v === 'pre:noest') s.noest = true; else if (v === 'pre:sent') { s.estado = 'Sentencia'; }
  else if (v.startsWith('usr:')) { const u = xViews()[+v.slice(4)]; if (u) Object.assign(s, { q: u.q || '', estado: u.estado || '', sentido: u.sentido || '', sort: u.sort || '', dir: u.dir || 1, all: !!u.all, pl7: !!u.pl7, noest: !!u.noest }); }
}
function xLog(t) {
  const lg = (t.exp?.log || []).map((e, i) => ({ ...e, i })).sort((a, b) => b.d.localeCompare(a.d));
  return `<div class="xtl"><div class="xfh">📝 Actuaciones</div>${lg.map(e => `<div class="xlg"><b>${fmtDate(e.d)}</b><span>${esc(e.t)}</span><button class="ico" data-act="xlogDel" data-id="${t.id}" data-i="${e.i}" title="Quitar">✕</button></div>`).join('')}
    <div class="xlgn"><input type="date" id="xlogd" value="${today()}"><input type="text" id="xlogt" placeholder="Ej.: enviado el expediente al juzgado"><button class="pill" data-act="xlogAdd" data-id="${t.id}">Añadir</button></div></div>`;
}
function listPlazoDot(l) {
  if (!l || !isExp(l)) return ''; const t0 = today();
  const ds = S.tasks.filter(t => t.listId === l.id && !t.done && t.exp?.plazo).map(t => dayDiff(t.exp.plazo, t0)); if (!ds.length) return '';
  const m = Math.min(...ds); return m < 0 ? '<i class="pdot over" title="Hay plazos vencidos">●</i>' : m <= 7 ? '<i class="pdot soon" title="Plazo en 7 días o menos">●</i>' : '';
}

/* ---- alta rápida de expediente (móvil): solo lo imprescindible ---- */
function xQuick(listId) {
  document.getElementById('xquick')?.remove();
  const d = document.createElement('div'); d.id = 'xquick';
  d.innerHTML = `<form><h3>Nuevo expediente</h3><label>Apellidos<input name="ape" autocomplete="off"></label><label>Nombre<input name="nom" autocomplete="off"></label><label>Nº recurso<input name="nrec" autocomplete="off"></label><label>Plazo límite<input name="plazo" type="date"></label>
    <div class="row"><button type="button" class="pill" data-q="x">Cancelar</button><button class="pill" style="background:var(--accent,#2564cf);color:#fff">Crear</button></div></form>`;
  document.body.appendChild(d);
  d.addEventListener('click', e => { if (e.target === d || e.target.dataset.q === 'x') d.remove(); });
  d.querySelector('form').addEventListener('submit', e => {
    e.preventDefault(); const f = e.target, t = baseTask({ listId, title: 'Nuevo expediente', start: today() }); t.exp = { ...EXP0 };
    ['ape', 'nom', 'nrec', 'plazo'].forEach(k => { if (f[k].value.trim()) t.exp[k] = f[k].value.trim(); }); t.title = expTitle(t);
    S.tasks.push(t); save(); d.remove(); ui.sel = t.id; render(); toast('✓ Expediente creado'); xDupWarn(t, 'nrec');
  });
  setTimeout(() => d.querySelector('[name=ape]').focus(), 50);
}

/* ---- expedientes vacíos (sin ningún dato) ---- */
function xEmpty() {
  return expTasks().filter(t => !t.done && !Object.entries(t.exp || {}).some(([k, v]) => k === 'log' ? (v || []).length : v) && !(t.note || '').trim() && !(t.steps || []).length && !(t.attachments || []).length && !(t.cmt || '').trim() && (!t.title || t.title === 'Nuevo expediente'));
}

/* ---- ficha de un expediente para imprimir / guardar como PDF ---- */
function xFicha(t) {
  if (!t) return; const x = expOf(t), dt = v => v ? fmtDate(v) : '';
  const rows = [...XF.map(f => [f[1], f[2] === 'date' ? dt(x[f[0]]) : x[f[0]]]), ['Fecha de entrada', dt(t.start)], ['Fecha de salida', dt(t.due)]].filter(r => r[1]);
  const log = [...(x.log || [])].sort((a, b) => (a.d || '').localeCompare(b.d || ''));
  const w = window.open('', '_blank'); if (!w) { toast('El navegador bloqueó la ventana: permite ventanas emergentes'); return; }
  w.document.write(`<!doctype html><meta charset="utf-8"><title>${esc(expTitle(t))}</title><style>body{font:14px/1.5 system-ui,sans-serif;margin:18mm;color:#111}h1{font-size:19px;margin:0 0 4px}h2{font-size:15px;margin:18px 0 6px;border-bottom:1px solid #999}.s{color:#555;margin-bottom:12px}table{border-collapse:collapse;width:100%}td{padding:4px 8px;border-bottom:1px solid #ddd;vertical-align:top}td:first-child{width:34%;color:#444;font-weight:600}pre{white-space:pre-wrap;font:inherit;margin:0}@page{margin:12mm}</style>
<h1>${esc(expTitle(t))}</h1><div class="s">${esc(L(t.listId)?.name || '')} · ${t.done ? 'Completado' : 'Abierto'} · impreso el ${fmtDate(today())}</div>
<table>${rows.map(r => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td></tr>`).join('')}</table>
${(t.note || '').trim() ? `<h2>Observaciones</h2><pre>${esc(t.note)}</pre>` : ''}
${log.length ? `<h2>Actuaciones</h2><table>${log.map(l => `<tr><td>${esc(dt(l.d))}</td><td>${esc(l.t)}</td></tr>`).join('')}</table>` : ''}`);
  w.document.close(); setTimeout(() => { w.focus(); w.print(); }, 300);
}

/* ---- escritos en Word (esqueletos con los datos del expediente; lo que falta sale resaltado entre corchetes) ---- */
function xDoc(t, kind) {
  if (!t) return; const x = expOf(t), dt = v => v ? fmtDate(v) : '';
  const f = (v, ph) => (v || '').toString().trim() ? esc(v) : `<span style="background:#ffff00">[${esc(ph)}]</span>`;
  const ph = txt => `<span style="background:#ffff00">[${esc(txt)}]</span>`;
  const quien = [x.nom, x.ape].filter(v => (v || '').trim()).join(' ');
  const hoy = new Date().toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
  const ref = `<p><b>Referencia:</b> ${f(x.id, 'ID')}${x.nrec ? ' · <b>Nº recurso:</b> ' + esc(x.nrec) : ''}<br><b>Interesado/a:</b> ${f(quien, 'nombre y apellidos')}<br><b>Procedimiento:</b> ${f([x.proc, x.tipo].filter(Boolean).join(' · '), 'procedimiento')}<br><b>Asunto:</b> ${f(x.asunto, 'asunto')}${x.notif ? '<br><b>Fecha de notificación:</b> ' + dt(x.notif) : ''}${x.plazo ? '<br><b>Plazo límite:</b> ' + dt(x.plazo) : ''}</p>`;
  const cierre = `<p>En ${ph('lugar')}, a ${hoy}.</p><p>${ph('Cargo')}<br><br><br>${ph('Nombre y firma')}</p>`;
  const DOCS = {
    alegaciones: ['Alegaciones', `<p style="text-align:right"><b>A ${f(x.organo, 'órgano destinatario')}</b></p>${ref}<h2>ALEGACIONES</h2><p><b>PRIMERA.-</b> ${ph('exponer los hechos')}</p><p><b>SEGUNDA.-</b> ${ph('fundamentos')}</p><p><b>SOLICITA:</b> ${ph('petición')}</p>${cierre}`],
    remision: ['Remisión de expediente', `<p style="text-align:right"><b>A ${f(x.organo, 'órgano destinatario')}</b></p>${ref}<h2>REMISIÓN DE EXPEDIENTE ADMINISTRATIVO</h2><p>En relación con el procedimiento de referencia, se remite el expediente administrativo correspondiente, integrado por los siguientes documentos:</p><ol><li>${ph('documento')}</li><li>${ph('documento')}</li><li>${ph('documento')}</li></ol>${cierre}`],
    informe: ['Informe del servicio', `${ref}<h2>INFORME DEL SERVICIO</h2><p><b>Antecedentes.-</b> ${ph('antecedentes')}</p><p><b>Actuación del servicio.-</b> ${f(x.actserv, 'actuación del servicio')}</p><p><b>Conclusión.-</b> ${ph('conclusión')}</p>${cierre}`],
  };
  const d = DOCS[kind]; if (!d) return;
  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>${esc(d[0])}</title><style>body{font-family:Calibri,Arial,sans-serif;font-size:12pt;line-height:1.4}h2{text-align:center;font-size:13pt;margin:18pt 0 10pt}</style></head><body>${d[1]}</body></html>`;
  const nm = (String(x.id || x.nrec || 'expediente').replace(/[^\w.-]+/g, '_') || 'expediente') + '-' + kind + '.doc';
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff', html], { type: 'application/msword' })); a.download = nm; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast('Escrito descargado: ' + nm + '. Rellena lo amarillo entre corchetes.');
}

/* ---- avisos de duplicado (mismo ID o Nº recurso) ---- */
const xN = v => String(v || '').trim().toLowerCase();
function xDupWarn(t, k) {
  const v = xN(t.exp?.[k]); if (!v || !T(t.id)) return;
  const g = lgOf(t.listId), o = S.tasks.filter(y => y.id !== t.id && y.exp && L(y.listId) && lgOf(y.listId) === g && xN(y.exp[k]) === v);
  if (o.length) toast('⚠ ' + (k === 'id' ? 'ID' : 'Nº recurso') + ' «' + t.exp[k] + '» ya existe en ' + o.length + ' expediente' + (o.length > 1 ? 's' : '') + ': ' + o.slice(0, 2).map(y => y.title.slice(0, 40)).join(' | '));
}
function xImpDup(body, keys) {
  const ix = keys.indexOf('id'), ir = keys.indexOf('nrec'); if (ix < 0 && ir < 0) return '';
  const ex = expTasks(), has = (k, v) => v && ex.some(y => xN(y.exp?.[k]) === xN(v));
  let n = 0; body.forEach(r => { if ((ix >= 0 && has('id', r[ix])) || (ir >= 0 && has('nrec', r[ir]))) n++; });
  return n ? `⚠ ${n} filas tienen un ID o Nº recurso que ya existe.\n` : '';
}

/* ---- historial de cambios de un expediente (desde el registro de la nube) ---- */
const xHist = t => cloud.on ? `<div class="xtl"><div class="xfh">🕘 Cambios <button class="pill" data-act="xhist" data-id="${t.id}">Ver quién cambió qué</button></div><div id="xh_${t.id}"></div></div>` : '';
async function xHistLoad(id) {
  const box = document.getElementById('xh_' + id); if (!box) return; box.innerHTML = '<p class="hint">Cargando…</p>';
  const { data, error } = await cloud.sb.from('task_log').select('at,op,by_user,by_email,old_data,new_data').eq('task_id', id).order('at', { ascending: false }).limit(40);
  if (error) { box.innerHTML = '<p class="hint">No se pudo cargar.</p>'; return; }
  const lab = Object.fromEntries(XF.map(f => [f[0], f[1]])), dt = v => /^\d{4}-\d\d-\d\d$/.test(v) ? fmtDate(v) : String(v || '—').slice(0, 40);
  const rows = data.map(r => {
    const o = r.old_data || {}, n = r.new_data; if (!n) return ['Borrado', []];
    const ch = []; XF.forEach(([k]) => { const a = (o.exp || {})[k] || '', b = (n.exp || {})[k] || ''; if (r.old_data && a !== b) ch.push(`${esc(lab[k])}: ${esc(dt(a))} → ${esc(dt(b))}`); });
    if (r.old_data && !!o.done !== !!n.done) ch.push(n.done ? 'Completado' : 'Reabierto');
    if (r.old_data && (o.note || '') !== (n.note || '')) ch.push('Observaciones');
    if (r.old_data && JSON.stringify((o.exp || {}).log || []) !== JSON.stringify((n.exp || {}).log || [])) ch.push('Actuaciones');
    return [r.old_data ? '' : 'Creado', ch, r];
  }).map((x, i) => [x[0], x[1], data[i]]).filter(x => x[0] || x[1].length);
  box.innerHTML = rows.length ? rows.map(([tag, ch, r]) => `<div class="xpl" style="grid-template-columns:120px 90px 1fr"><b>${new Date(r.at).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</b><span>${r.by_user && r.by_user === cloud.meId ? 'tú' : r.by_email ? esc(nameOf(r.by_email)) : '—'}</span><em>${tag ? esc(tag) : ch.join(' · ')}</em></div>`).join('') : '<p class="hint">Sin cambios registrados en los campos del expediente (el registro guarda 45 días).</p>';
}

/* ---- expediente completo en un solo Word: ficha + observaciones + pasos + actuaciones + adjuntos + historial de cambios ---- */
async function xCompleto(t) {
  if (!t) return; const x = expOf(t), dt = v => v ? fmtDate(v) : '';
  const tb = rows => `<table border="1" cellspacing="0" cellpadding="4" style="border-collapse:collapse;width:100%">${rows.map(r => `<tr>${r.map((c, i) => `<td${i === 0 ? ' style="width:32%;background:#f2f2f2"><b' : '><span'}>${c}</${i === 0 ? 'b' : 'span'}></td>`).join('')}</tr>`).join('')}</table>`;
  const ficha = [...XF.map(f => [f[1], f[2] === 'date' ? dt(x[f[0]]) : x[f[0]]]), ['Fecha de entrada', dt(t.start)], ['Fecha de salida', dt(t.due)]].filter(r => r[1]).map(r => [esc(r[0]), esc(r[1])]);
  const log = [...(x.log || [])].sort((a, b) => (a.d || '').localeCompare(b.d || ''));
  let hist = null;
  if (cloud.on) {
    try {
      const { data, error } = await cloud.sb.from('task_log').select('at,old_data,new_data,by_user,by_email').eq('task_id', t.id).order('at', { ascending: true }).limit(200);
      if (!error) hist = data;
    } catch (e) { /* sin historial */ }
  }
  const lab = Object.fromEntries(XF.map(f => [f[0], f[1]])), dv = v => /^\d{4}-\d\d-\d\d$/.test(v) ? fmtDate(v) : String(v || '—').slice(0, 60);
  const histRows = (hist || []).map(r => {
    const o = r.old_data || {}, n = r.new_data; const quien = r.by_user && r.by_user === cloud.meId ? 'yo' : r.by_email ? nameOf(r.by_email) : '—';
    const f = new Date(r.at).toLocaleString('es-ES', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    if (!n) return [esc(f), esc(quien) + ': borrado'];
    if (!r.old_data) return [esc(f), esc(quien) + ': creado'];
    const ch = []; XF.forEach(([k]) => { const a = (o.exp || {})[k] || '', b = (n.exp || {})[k] || ''; if (a !== b) ch.push(`${lab[k]}: ${dv(a)} → ${dv(b)}`); });
    if (!!o.done !== !!n.done) ch.push(n.done ? 'completado' : 'reabierto');
    if ((o.note || '') !== (n.note || '')) ch.push('observaciones');
    if (JSON.stringify((o.exp || {}).log || []) !== JSON.stringify((n.exp || {}).log || [])) ch.push('actuaciones');
    return ch.length ? [esc(f), esc(quien) + ': ' + esc(ch.join(' · '))] : null;
  }).filter(Boolean);
  const sec = (h, body) => `<h2>${h}</h2>${body}`;
  const body = `<h1>${esc(expTitle(t))}</h1><p style="color:#555">${esc(L(t.listId)?.name || '')} · ${t.done ? 'Completado' : 'Abierto'} · generado el ${fmtDate(today())}</p>`
    + sec('Datos del expediente', tb(ficha))
    + ((t.note || '').trim() ? sec('Observaciones', `<p>${esc(t.note).replace(/\n/g, '<br>')}</p>`) : '')
    + (t.steps && t.steps.length ? sec('Pasos', `<ul>${t.steps.map(s => `<li>${s.done ? '☑' : '☐'} ${esc(s.t)}</li>`).join('')}</ul>`) : '')
    + (log.length ? sec('Actuaciones', tb(log.map(l => [esc(dt(l.d)), esc(l.t)]))) : '')
    + ((t.attachments || []).length ? sec('Documentos adjuntos', `<ul>${t.attachments.map(a => `<li>${esc(a.name)}</li>`).join('')}</ul>`) : '')
    + (hist === null ? (cloud.on ? '<p style="color:#888">(No se pudo cargar el historial de cambios.)</p>' : '') : sec('Historial de cambios (últimos 45 días)', histRows.length ? tb(histRows) : '<p style="color:#888">Sin cambios registrados.</p>'));
  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>${esc(expTitle(t))}</title><style>body{font-family:Calibri,Arial,sans-serif;font-size:11pt;line-height:1.35}h1{font-size:17pt;margin:0 0 4pt}h2{font-size:13pt;margin:16pt 0 6pt;border-bottom:1px solid #999}</style></head><body>${body}</body></html>`;
  const nm = (String(x.id || x.nrec || 'expediente').replace(/[^\w.-]+/g, '_') || 'expediente') + '-completo.doc';
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff', html], { type: 'application/msword' })); a.download = nm; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast('Expediente completo descargado: ' + nm);
}

/* ---- calendario (.ics) con plazos y vistas de los expedientes abiertos ---- */
function xIcs() {
  const pad = d => d.replace(/-/g, ''), nx = d => pad(addDays(d, 1)), esc2 = v => String(v).replace(/[\\;,]/g, m => '\\' + m).replace(/\r?\n/g, '\\n');
  const ev = []; expTasks().filter(t => !t.done).forEach(t => [['plazo', 'Plazo'], ['vista', 'Vista']].forEach(([k, n]) => { const d = t.exp?.[k]; if (d) ev.push(['BEGIN:VEVENT', 'UID:exp-' + t.id + '-' + k + '@mistareas', 'DTSTAMP:' + new Date().toISOString().replace(/[-:]|\.\d+/g, ''), 'DTSTART;VALUE=DATE:' + pad(d), 'DTEND;VALUE=DATE:' + nx(d), 'SUMMARY:' + esc2(n + ': ' + t.title), k === 'plazo' ? 'BEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:Plazo\r\nTRIGGER:-P2D\r\nEND:VALARM' : '', 'END:VEVENT'].filter(Boolean).join('\r\n')); }));
  if (!ev.length) return toast('No hay plazos ni vistas en expedientes abiertos');
  const blob = new Blob(['BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Mis Tareas//ES\r\n' + ev.join('\r\n') + '\r\nEND:VCALENDAR'], { type: 'text/calendar;charset=utf-8' }), a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'expedientes-plazos.ics'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast('📅 ' + ev.length + ' eventos: abre el archivo o impórtalo en Google Calendar');
}

/* ---- informe de expedientes (imprimible o por correo a uno mismo) ---- */
function xInformeDatos() {
  const ts = expTasks().filter(t => !t.done), t0 = today(), cnt = {};
  ts.forEach(t => { const e = t.exp?.estado || 'Sin estado'; cnt[e] = (cnt[e] || 0) + 1; });
  const pl = ts.filter(t => t.exp?.plazo && dayDiff(t.exp.plazo, t0) <= 7).sort((a, b) => a.exp.plazo.localeCompare(b.exp.plazo));
  const st = ts.filter(t => t.exp?.proxima && t.exp.proxAt && dayDiff(t0, t.exp.proxAt) > 15);
  const sin = ts.filter(t => !t.exp?.estado);
  return { n: ts.length, cnt, pl, st, sin, t0 };
}
function xInforme(mail) {
  const d = xInformeDatos(), dl = t => { const n = dayDiff(t.exp.plazo, d.t0); return (n < 0 ? 'vencido hace ' + -n + ' d' : n === 0 ? 'hoy' : 'en ' + n + ' d') + ' (' + fmtDate(t.exp.plazo) + ')'; };
  const L1 = [`Informe de expedientes — ${fmtDate(d.t0)}`, `Abiertos: ${d.n}`, '', 'Por estado:', ...Object.entries(d.cnt).map(([k, v]) => `  ${k}: ${v}`), '', `Plazos vencidos o en 7 días (${d.pl.length}):`, ...d.pl.map(t => `  ${dl(t)} · ${t.title}`),
    '', `Próxima acción sin actualizar hace más de 15 días (${d.st.length}):`, ...d.st.map(t => `  ${t.exp.proxima} · ${t.title}`), '', `Sin estado (${d.sin.length}):`, ...d.sin.slice(0, 30).map(t => `  ${t.title}`)];
  if (mail) { if (!cloud.me) return toast('Necesitas iniciar sesión'); return sendMail(cloud.me, 'Informe de expedientes · ' + fmtDate(d.t0), L1.join('\n')); }
  const w = window.open('', '_blank'); if (!w) return toast('El navegador bloqueó la ventana: permite ventanas emergentes');
  w.document.write('<!doctype html><meta charset="utf-8"><title>Informe de expedientes</title><style>body{font:14px/1.5 system-ui,sans-serif;margin:18mm;color:#111}pre{white-space:pre-wrap;font:inherit}</style><pre>' + esc(L1.join('\n')) + '</pre>'); w.document.close(); setTimeout(() => { w.focus(); w.print(); }, 300);
}

/* ---- cadena del asunto: reclamación → recurso administrativo → recurso judicial (campo exp.prev = id de la tarea anterior) ---- */
function xPrevSel(t) {
  const x = expOf(t), desc = new Set(), walk = id => { expTasks().filter(o => expOf(o).prev === id).forEach(o => { if (!desc.has(o.id)) { desc.add(o.id); walk(o.id); } }); }; walk(t.id);
  const ape = (x.ape || '').trim().toLowerCase(), same = o => ape && (expOf(o).ape || '').trim().toLowerCase() === ape ? 1 : 0;
  const c = expTasks().filter(o => o.id !== t.id && !desc.has(o.id)).sort((a, b) => same(b) - same(a) || a.title.localeCompare(b.title, 'es'));
  return `<label class="xl xw">Viene de (expediente anterior del mismo asunto)<select data-f="x_prev"><option value=""></option>${c.map(o => `<option value="${o.id}" ${x.prev === o.id ? 'selected' : ''}>${esc((L(o.listId)?.name || '') + ' · ' + o.title.slice(0, 80))}</option>`).join('')}</select></label>`;
}
function xChain(t) {
  const byPrev = {}; expTasks().forEach(o => { const p = expOf(o).prev; if (p) (byPrev[p] ||= []).push(o); });
  let root = t; const seen = new Set([t.id]);
  while (expOf(root).prev) { const p = T(expOf(root).prev); if (!p || seen.has(p.id)) break; seen.add(p.id); root = p; }
  const out = [], vis = new Set(), walk = (o, d) => { if (vis.has(o.id)) return; vis.add(o.id); out.push([o, d]); (byPrev[o.id] || []).sort((a, b) => (a.start || '').localeCompare(b.start || '')).forEach(c => walk(c, d + 1)); };
  walk(root, 0); if (out.length < 2) return '';
  return `<div class="xtl"><div class="xfh">⛓ Cadena del asunto (${out.length})</div>${out.map(([o, d]) => { const e = expOf(o); return `<div class="xpl ${o.id === t.id ? 'cur' : ''}" style="margin-left:${d * 14}px" data-act="gOpen" data-l="${o.listId}" data-id="${o.id}"><b>${esc(e.estado || '—')}${e.sentido ? ' · ' + esc(e.sentido) : ''}</b><span>${esc(L(o.listId)?.name || '')}${e.plazo && !o.done ? ' · plazo ' + fmtDate(e.plazo) : ''}</span><em>${esc(o.title)}</em></div>`; }).join('')}</div>`;
}
function xNext(o) {
  if (!o) return;
  const ls = S.lists.filter(l => isExp(l) && l.id !== o.listId); if (!ls.length) { toast('No hay otra lista de expedientes'); return; }
  const cur = L(o.listId)?.name || '', nx = /reclama/i.test(cur) ? /recursos adm|administrativ/i : /recursos adm|administrativ/i.test(cur) ? /judicial/i : null;
  let dest = nx && ls.find(l => nx.test(l.name));
  if (!dest || !confirm(`¿Crear la siguiente fase en «${dest.name}»?\n\nAceptar = sí. Cancelar = elegir otra lista.`)) {
    dest = ls[(+prompt('¿En qué lista? Escribe el número:\n' + ls.map((l, i) => `${i + 1}. ${l.name}`).join('\n'), '1')) - 1]; if (!dest) return;
  }
  const x = expOf(o), t = baseTask({ listId: dest.id, title: '', start: today() });
  t.exp = { ...EXP0, ape: x.ape, nom: x.nom, asunto: x.asunto, carpeta: x.carpeta, prev: o.id }; t.title = expTitle(t);
  if (x.estado !== 'Archivado' && confirm('¿Pasar el expediente anterior a «Archivado»?')) expSet(o, 'estado', 'Archivado');
  S.tasks.push(t); save(); ui.view = 'list:' + dest.id; ui.sel = t.id; render();
  toast('➡ Siguiente fase creada en «' + dest.name + '»: pon su ID, órgano y plazo');
}

/* ---- datos personales fuera de la app: en Google Calendar y Recordatorios de Apple los expedientes salen sin apellidos ni nombre (Ajustes) ---- */
const extPriv = t => S.settings.privExp !== false && isExp(L(t.listId));
function extTitle(t) {
  if (!extPriv(t)) return t.title;
  const x = expOf(t); return [x.id, x.nrec, x.proc, x.tipo].map(v => (v || '').trim()).filter(Boolean).join(' · ') || 'Expediente';
}
