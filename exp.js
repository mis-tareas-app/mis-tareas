'use strict';
/* ===== Listas de expedientes (grupo ESCR/RECLA/REC): ficha, tabla con orden/filtros/columnas, edición en la tabla, exportar, duplicar ===== */
const isExp = l => { const g = l && groups().find(g => g.id === lgOf(l.id)); return !!g && (!!g.exp || /^escr\/recla/i.test(g.name.trim())); };
const EXP0 = Object.freeze({ id: '', ape: '', nom: '', act: '', nrec: '', proc: '', tipo: '', asunto: '', organo: '', estado: '', notif: '', plazo: '', sentido: '', abogado: '', cuantia: '', vista: '', recpos: '', carpeta: '' });
const ESTADOS = ['Recibido', 'Alegaciones', 'Expediente remitido', 'Vista o juicio', 'Sentencia', 'Ejecución', 'Archivado'];
const SENTIDOS = ['Estimado', 'Desestimado', 'Estimado parcialmente', 'Inadmitido', 'Desistido'];
// [clave, etiqueta, tipo, opciones]
const XF = [['id', 'ID'], ['nrec', 'Nº recurso'], ['ape', 'Apellidos'], ['nom', 'Nombre'], ['proc', 'Procedimiento'], ['tipo', 'Tipo'], ['asunto', 'Asunto'],
  ['organo', 'Órgano'], ['estado', 'Estado del procedimiento', 'sel', ESTADOS], ['notif', 'Fecha de notificación', 'date'], ['plazo', 'Plazo límite', 'date'], ['sentido', 'Sentido de la resolución', 'sel', SENTIDOS],
  ['abogado', 'Abogado / letrado'], ['cuantia', 'Cuantía'], ['vista', 'Fecha de vista o señalamiento', 'date'], ['recpos', 'Recurso posible'], ['carpeta', 'Carpeta de documentos (enlace)']];
const XT = ['proc', 'tipo', 'asunto'];
const expFields = () => XF;
const expOf = t => t.exp || EXP0;
function expTitle(t) {
  const x = expOf(t), nm = [(x.ape || '').trim().toUpperCase(), (x.nom || '').trim()].filter(Boolean).join(', ');
  return [(x.id || '').trim(), (x.nrec || '').trim(), nm, ...XT.map(k => (x[k] || '').trim())].filter(Boolean).join(' · ') || 'Nuevo expediente';
}
function expSet(t, k, v) { t.exp ||= { ...EXP0 }; t.exp[k] = v; t.title = expTitle(t); }
const expTasks = () => S.tasks.filter(t => isExp(L(t.listId)));
const xPlazoCls = t => { const p = expOf(t).plazo; return p && !t.done ? (p < today() ? 'over' : dayDiff(p, today()) <= 7 ? 'soon' : '') : ''; };

function expForm(t) {
  if (!isExp(L(t.listId))) return '';
  const x = expOf(t), sug = k => [...new Set(expTasks().filter(y => y.exp && y.exp[k]).map(y => y.exp[k]))].sort();
  const f = ([k, lb, ty, op]) => { if (ty === 'sel') return `<label class="xl">${lb}<select data-f="x_${k}"><option value=""></option>${op.map(o => `<option ${x[k] === o ? 'selected' : ''}>${o}</option>`).join('')}</select></label>`;
    if (ty === 'date') return `<label class="xl">${lb}<input type="date" data-f="x_${k}" value="${esc(x[k] || '')}"></label>`;
    const dl = ['proc', 'tipo', 'organo', 'abogado', 'recpos'].includes(k); return `<label class="xl">${lb}<input type="text" data-f="x_${k}" value="${esc(x[k] || '')}" ${dl ? `list="xs_${k}" autocomplete="off"` : ''}></label>${dl ? `<datalist id="xs_${k}">${sug(k).map(a => `<option value="${esc(a)}">`).join('')}</datalist>` : ''}`; };
  return `<div class="dsec xf"><div class="xfh">📁 Expediente</div><div class="xgrid">
    ${XF.map(f).join('')}
    <label class="xl">Fecha de entrada<input type="date" data-f="start" value="${esc(t.start || '')}"></label>
    <label class="xl">Fecha de salida<input type="date" data-f="due" value="${esc(t.due || '')}"></label>
    <label class="xl xw">Observaciones<textarea data-f="note" rows="3">${esc(t.note)}</textarea></label></div>
    <div class="xacts">${/^https?:\/\//i.test(x.carpeta || '') ? `<a class="pill" href="${esc(x.carpeta)}" target="_blank" rel="noopener">📂 Abrir carpeta</a>` : ''}<button class="pill" data-act="expDup" data-id="${t.id}">⧉ Duplicar expediente</button></div></div>`;
}

/* ---- tabla ---- */
const xs = () => (ui.xs ||= { sort: '', dir: 1, q: '', estado: '', sentido: '', all: false });
const xHidden = () => { try { return JSON.parse(localStorage.getItem('mt_xhide') || '[]'); } catch { return []; } };
const XSHORT = { estado: 'Estado', sentido: 'Sentido', notif: 'Notificación', vista: 'Vista', carpeta: 'Carpeta', abogado: 'Abogado' };
const xCols = all => [...(all ? [['_l', 'Lista']] : []), ...XF.map(f => [f[0], XSHORT[f[0]] || f[1], f[2], f[3]]), ['start', 'Entrada', 'date'], ['due', 'Salida', 'date'], ['note', 'Observaciones']];
const xVal = (t, k) => k === '_l' ? (L(t.listId)?.name || '') : k === 'start' ? t.start || '' : k === 'due' ? t.due || '' : k === 'note' ? t.note || '' : expOf(t)[k] || '';
function xRows(list, active, done) {
  const s = xs(), q = s.q.trim().toLowerCase();
  let A = active, D = done;
  if (s.all) { const g = lgOf(list.id), ts = S.tasks.filter(t => L(t.listId) && lgOf(t.listId) === g); A = ts.filter(t => !t.done); D = ts.filter(t => t.done); }
  const keep = t => (!s.estado || expOf(t).estado === s.estado) && (!s.sentido || expOf(t).sentido === s.sentido) && (!q || [t.title, t.note, ...Object.values(expOf(t))].join(' ').toLowerCase().includes(q));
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
  const tr = t => `<tr class="task ${t.done ? 'done' : ''} ${ui.sel === t.id ? 'sel' : ''}" data-id="${t.id}"><td class="xc"><button class="chk" data-act="toggle" aria-label="Completar">✓</button></td>${cols.map(c => cell(t, c)).join('')}</tr>`;
  const th = c => `<th class="xs ${s.sort === c[0] ? 'on' : ''}" data-act="xsort" data-k="${c[0]}" title="Ordenar">${c[1]}${s.sort === c[0] ? (s.dir > 0 ? ' ▲' : ' ▼') : ''}</th>`;
  const opt = (arr, cur) => `<option value="">Todos</option>${arr.map(o => `<option ${cur === o ? 'selected' : ''}>${o}</option>`).join('')}`;
  return `<div class="xbar noprint"><button class="pill" data-act="expNew" data-l="${list.id}">＋ Nuevo expediente</button>
    <input id="xq" type="search" placeholder="Buscar ID, apellidos, nº recurso…" value="${esc(s.q)}">
    <label>Estado <select id="xe">${opt(ESTADOS, s.estado)}</select></label><label>Sentido <select id="xsn">${opt(SENTIDOS, s.sentido)}</select></label>
    <label class="xchk"><input type="checkbox" id="xall" ${s.all ? 'checked' : ''}> Todo el grupo</label>
    <details class="xcol"><summary class="pill">Columnas</summary><div>${allc.map(c => `<label><input type="checkbox" data-xcol="${c[0]}" ${hid.includes(c[0]) ? '' : 'checked'}> ${c[1]}</label>`).join('')}</div></details>
    <button class="pill" data-act="xcsv" title="Se abre en Excel">⇩ Excel</button><button class="pill" data-act="xprint">🖨 PDF / imprimir</button>
    <span class="hint">${A.length} abiertos · ${D.length} cerrados${s.all ? ' del grupo' : ''}</span></div>
    <div class="tw xwrap"><table class="xtb"><thead><tr><th></th>${cols.map(th).join('')}</tr></thead><tbody>${A.map(tr).join('')}${D.length ? `<tr class="xsep"><td colspan="${cols.length + 1}">Completados (${D.length})</td></tr>${D.map(tr).join('')}` : ''}</tbody></table></div>`;
}
function xRerender(focusId) { renderMain(); if (focusId) { const e = document.getElementById(focusId); if (e) { e.focus(); const l = e.value.length; try { e.setSelectionRange(l, l); } catch { } } } }
document.addEventListener('input', e => { if (e.target.id === 'xq') { xs().q = e.target.value; clearTimeout(xs().tm); xs().tm = setTimeout(() => xRerender('xq'), 200); } });
document.addEventListener('change', e => {
  const t0 = e.target;
  if (t0.id === 'xe') { xs().estado = t0.value; xRerender(); }
  else if (t0.id === 'xsn') { xs().sentido = t0.value; xRerender(); }
  else if (t0.id === 'xall') { xs().all = t0.checked; xRerender(); }
  else if (t0.dataset?.xcol) { const h = xHidden().filter(k => k !== t0.dataset.xcol); if (!t0.checked) h.push(t0.dataset.xcol); localStorage.setItem('mt_xhide', JSON.stringify(h)); renderMain(); const d = document.querySelector('.xcol'); if (d) d.open = true; }
  else if (t0.dataset?.xi) { const t = T(t0.dataset.id); if (!t) return; expSet(t, t0.dataset.xi, t0.value); save(); xRerender(); }
});
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act="expNew"],[data-act="xsort"],[data-act="xcsv"],[data-act="xprint"],[data-act="expDup"]'); if (!b) return;
  const a = b.dataset.act;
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
  } else if (a === 'xprint') {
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
