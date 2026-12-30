'use strict';
/* ===== Historial de cambios (con deshacer) y Línea de tiempo ===== */
const HLAB = { done: 'Completada', due: 'Vence', title: 'Título', wait: 'En espera', cmt: 'Comentario', note: 'Nota', steps: 'Pasos', important: 'Importante', start: 'Inicio', assignees: 'Responsables', coordinator: 'Coordinador', tags: 'Temáticas', listId: 'Lista', pct: 'Progreso', time: 'Hora', reminder: 'Recordatorio', repeat: 'Repetición' };
const hShort = v => v === null || v === undefined || v === '' ? '—' : typeof v === 'boolean' ? (v ? 'sí' : 'no') : typeof v === 'object' ? '…' : String(v).slice(0, 40);
function hDiff(o, n) {
  if (!n) return '<span class="hdel">Tarea borrada</span>';
  const ks = [...new Set([...Object.keys(o || {}), ...Object.keys(n)])].filter(k => HLAB[k] && JSON.stringify(o?.[k]) !== JSON.stringify(n[k]));
  return ks.map(k => typeof n[k] === 'object' || typeof o?.[k] === 'object' ? `<span class="hchg"><b>${HLAB[k]}</b> cambiado</span>` : `<span class="hchg"><b>${HLAB[k]}</b> ${esc(hShort(o?.[k]))} → ${esc(hShort(n[k]))}</span>`).join('') || '<span class="hchg">Otros cambios</span>';
}
async function histLoad() {
  const h = ui.hist ||= { rows: null, q: '', list: '', err: '' };
  if (!cloud.on || !cloud.sb) { h.rows = []; h.err = 'El historial necesita la sincronización en la nube.'; return; }
  const { data, error } = await cloud.sb.from('task_log').select('*').order('at', { ascending: false }).limit(300);
  h.rows = data || []; h.err = error ? 'No se pudo cargar el historial.' : '';
}
function renderHist(m) {
  m.dataset.bg = 'none'; m.style.background = '';
  const h = ui.hist ||= { rows: null, q: '', list: '', err: '' };
  if (h.rows === null) { histLoad().then(() => ui.view === 'hist' && renderMain()); }
  const q = h.q.toLowerCase(), rows = (h.rows || []).filter(r => (!h.list || r.list_id === h.list) && (!q || ((r.new_data || r.old_data)?.title || '').toLowerCase().includes(q)));
  const lists = [...new Set((h.rows || []).map(r => r.list_id))].map(L).filter(Boolean);
  const items = rows.map(r => { const d = r.new_data || r.old_data || {}, l = L(r.list_id), me = r.by_user && r.by_user === cloud.meId;
    return `<div class="hrow"><div class="hwhen">${new Date(r.at).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}<small>${me ? 'tú' : r.by_email ? esc(nameOf(r.by_email)) : r.by_user ? 'otra persona' : 'sistema'}</small></div>
      <div class="hmain"><div class="htit">${esc(d.title || 'Tarea')}</div><div class="hsub">${l ? `<span class="lchip" style="--lc:${esc(l.color || '#888')}">${esc(l.emoji || '')} ${esc(l.name)}</span>` : ''}${hDiff(r.old_data, r.new_data)}</div></div>
      <button class="pill" data-act="histUndo" data-id="${r.id}">↶ Deshacer</button></div>`; }).join('');
  m.innerHTML = `<div class="mhead noprint"><button class="burger" data-act="burger">☰</button><h1>🕘 Historial de cambios<span class="sub">últimos 45 días</span></h1></div>
  <div class="scroll exdash" id="scroll"><div class="dfbar"><label>Buscar tarea<input id="hq" value="${esc(h.q)}" placeholder="título…"></label><label>Lista<select id="hl"><option value="">Todas</option>${lists.map(l => `<option value="${l.id}" ${h.list === l.id ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select></label><button class="pill" data-act="histReload">↻ Actualizar</button><span class="hint">${rows.length} cambios</span></div>
  <p class="hint">«Deshacer» devuelve la tarea al estado que tenía antes de ese cambio (también recupera tareas borradas).</p>
  <section class="excard span3">${h.err ? `<p class="hint">${esc(h.err)}</p>` : h.rows === null ? '<p class="hint">Cargando…</p>' : items || '<p class="hint">Aún no hay cambios registrados.</p>'}</section></div>`;
  m.querySelector('.exdash').insertAdjacentHTML('beforeend', bkHtml(h));
  if (h.bk === undefined) { h.bk = { dias: null, dia: '', list: '', rows: null, busy: false }; bkDias(); }
  const hq = $('#hq'); if (hq) hq.oninput = e => { h.q = e.target.value; clearTimeout(h.t); h.t = setTimeout(() => { renderMain(); const x = $('#hq'); x.focus(); x.setSelectionRange(h.q.length, h.q.length); }, 250); };
  const hl = $('#hl'); if (hl) hl.onchange = e => { h.list = e.target.value; renderMain(); };
}
/* Línea de tiempo de las listas de suples */
function renderGantt(m) {
  m.dataset.bg = 'none'; m.style.background = '';
  const g = ui.gt ||= { days: 90, dir: '' }, t0 = today(), s0 = addDays(t0, -14), tot = g.days + 14;
  const gs = groups().find(x => /^suples?$/i.test(x.name.trim()));
  const ls = S.lists.filter(l => (gs ? lgOf(l.id) === gs.id : typeof faseInfo === 'function' && faseInfo(l)) && (!g.dir || (l.dir || '') === (g.dir === '__none' ? '' : g.dir)));
  const pos = d => Math.max(0, Math.min(100, dayDiff(d, s0) / tot * 100));
  const rows = ls.map(l => ({ l, f: faseInfo(l), ts: S.tasks.filter(t => t.listId === l.id && !t.done && t.due), dn: S.tasks.filter(t => t.listId === l.id && t.done && t.completedAt && ymd(new Date(t.completedAt)) >= s0) })).filter(r => r.ts.length || r.dn.length).sort((a, b) => (a.ts.map(t => t.due).sort()[0] || '9999').localeCompare(b.ts.map(t => t.due).sort()[0] || '9999') || b.dn.length - a.dn.length);
  const sin = ls.length - rows.length;
  let ticks = ''; for (let i = 0; i <= tot; i++) { const d = addDays(s0, i), dt = parseD(d); if (dt.getDay() === 1) ticks += `<i class="gtk ${dt.getDate() <= 7 ? 'mo' : ''}" style="left:${i / tot * 100}%"><span>${dt.getDate() <= 7 ? dt.toLocaleDateString('es-ES', { month: 'short', day: 'numeric' }) : dt.getDate()}</span></i>`; }
  const body = rows.map(r => { const col = r.f ? FASES[r.f.fase][2] : '#64748b';
    const marks = r.ts.map(t => { const late = t.due < t0, p = pos(t.due), w = t.start && t.start < t.due ? Math.max(.6, pos(t.due) - pos(t.start)) : 0;
      return (w ? `<i class="gbar" style="left:${pos(t.start)}%;width:${w}%;background:${late ? 'var(--viz-late)' : col}"></i>` : '') + `<b class="gdot ${late ? 'late' : ''}" data-act="gOpen" data-l="${t.listId}" data-id="${t.id}" style="left:${p}%;--c:${late ? 'var(--viz-late)' : col}" title="${esc(t.title)} · vence ${fmtDate(t.due)}"></b>`; }).join('');
    const dn = r.dn.map(t => `<b class="gdone" data-act="gOpen" data-l="${t.listId}" data-id="${t.id}" style="left:${pos(ymd(new Date(t.completedAt)))}%" title="✓ ${esc(t.title)} · hecha ${fmtDate(ymd(new Date(t.completedAt)))}"></b>`).join('');
    return `<div class="grow"><div class="glb" data-act="exOpen" data-l="${r.l.id}"><span class="lchip" style="--lc:${esc(r.l.color || '#888')}">${esc(r.l.emoji || '')} ${esc(r.l.name)}</span>${r.f ? `<span class="exph" style="--c:${col}">${r.f.fase + 1}</span>` : ''}</div><div class="gtr">${dn}${marks}</div></div>`; }).join('');
  const chipD = (v, txt, c = '#64748b') => `<button class="dch ${g.dir === v ? 'on' : ''}" style="--dc:${c}" data-act="gf" data-k="dir" data-v="${esc(v)}">${esc(txt)}</button>`;
  const chipN = n => `<button class="dch ${g.days === n ? 'on' : ''}" style="--dc:#2564cf" data-act="gf" data-k="days" data-v="${n}">${n} días</button>`;
  m.innerHTML = `<div class="mhead noprint"><button class="burger" data-act="burger">☰</button><h1>📅 Línea de tiempo<span class="sub">Grupo SUPLES · ${rows.length} listas con actividad o fechas</span></h1></div>
  <div class="scroll exdash" id="scroll"><div class="exfilters noprint"><div class="exfl"><span>Dirección</span>${chipD('', 'Todas')}${DIRS.map((x, i) => chipD(x, DIRSHORT[i], DIRCOL[i])).join('')}</div><div class="exfl"><span>Periodo</span>${[30, 60, 90, 180].map(chipN).join('')}</div></div>
  <section class="excard span3"><header><h3>Vencimientos pendientes</h3><span>Punto grande = tarea pendiente con fecha (rojo = atrasada). Cuadrito verde = tarea que completaste en los últimos 14 días. Las barras unen inicio y fin. La línea azul es hoy. Pulsa un punto para abrir la tarea.</span></header>
    <div class="gwrap"><div class="grow ghead"><div class="glb"></div><div class="gtr">${ticks}</div></div><div class="gbody">${body || '<p class="hint">No hay tareas pendientes con fecha ni completadas en los últimos 14 días con estos filtros. Pon fecha de vencimiento a las tareas para verlas aquí.</p>'}<i class="gtoday" style="left:calc(var(--glw) + (100% - var(--glw)) * ${pos(t0) / 100})"></i></div></div>
    ${sin ? `<p class="hint">${sin} listas no tienen tareas con fecha ni completadas recientemente.</p>` : ''}</section></div>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act="gOpen"],[data-act="gf"],[data-act="histUndo"],[data-act="histReload"]'); if (!b) return;
  const a = b.dataset.act;
  if (a === 'gf') { const g = ui.gt ||= { days: 90, dir: '' }; g[b.dataset.k] = b.dataset.k === 'days' ? +b.dataset.v : (g.dir === b.dataset.v ? '' : b.dataset.v); renderMain(); }
  else if (a === 'gOpen') { ui.view = 'list:' + b.dataset.l; ui.sel = b.dataset.id; render(); }
  else if (a === 'histReload') { ui.hist.rows = null; renderMain(); }
  else if (a === 'histUndo') {
    const r = (ui.hist?.rows || []).find(x => String(x.id) === b.dataset.id); if (!r || !r.old_data) return;
    if (!confirm('¿Devolver «' + (r.old_data.title || 'la tarea') + '» al estado anterior a este cambio?')) return;
    cloud.sb.from('tasks').upsert({ id: r.task_id, list_id: r.list_id, data: r.old_data, updated_at: new Date().toISOString() }).then(({ error }) => {
      if (error) return toast('No se pudo deshacer.');
      toast('↶ Cambio deshecho'); ui.hist.rows = null; setTimeout(() => { cloud.pull ? cloud.pull() : 0; renderMain(); }, 700);
    });
  }
});
/* Añadir tarea desde fuera (atajo del iPhone): https://…/mis-tareas/?add=Título[&nota=…] la crea en la bandeja de entrada */
(() => {
  const q = new URLSearchParams(location.search), add = (q.get('add') || '').trim(); if (!add) return;
  const nota = q.get('nota') || '', key = 'mt_qa_' + add + nota; history.replaceState(null, '', location.pathname);
  if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, '1');
  let n = 0; const iv = setInterval(() => {
    n++; const ok = S.lists.length && (!cloud.on || /Sincronizado/.test(cloud.status || ''));
    if (!ok && n < 60) return; clearInterval(iv); if (!S.lists.length) return;
    const t = baseTask({ title: add.slice(0, 300), note: nota.slice(0, 5000) }); S.tasks.push(t); save(); ui.view = 'list:' + t.listId; ui.sel = t.id; render(); toast('✓ Tarea añadida: ' + t.title);
  }, 500);
})();

/* Copias diarias: recuperar tareas borradas o cambiadas desde una copia (solo listas de las que eres miembro) */
async function bkDias() {
  const b = ui.hist.bk; if (!cloud.on || !cloud.sb) { b.dias = []; return; }
  const { data } = await cloud.sb.rpc('backup_dias'); b.dias = data || []; b.dia ||= b.dias[0] || ''; if (ui.view === 'hist') renderMain();
}
function bkHtml(h) {
  const b = h.bk; if (!b) return '';
  const lists = S.lists.slice().sort((x, y) => x.name.localeCompare(y.name, 'es'));
  const rows = b.rows ? (b.rows.length ? b.rows.map(r => `<div class="hrow"><div class="hwhen">${r.falta ? 'Falta' : 'Distinta'}<small>en la lista</small></div><div class="hmain"><div class="htit">${esc(r.data.title || 'Tarea')}</div><div class="hsub">${r.falta ? '<span class="hdel">Borrada o movida desde esa copia</span>' : hDiff(r.cur, r.data)}</div></div><button class="pill" data-act="bkRestore" data-id="${r.id}">↶ Restaurar</button></div>`).join('') : '<p class="hint">La lista está igual que en esa copia.</p>') : '';
  const faltan = b.rows ? b.rows.filter(r => r.falta).length : 0;
  return `<section class="excard span3"><header><h3>🗄 Copias diarias</h3><span>se guardan 14 días</span></header>
    <p class="hint">Elige una lista y un día: se comparan sus tareas con la copia y puedes recuperar las borradas o devolver una tarea a como estaba.</p>
    <div class="dfbar"><label>Lista<select id="bkl"><option value="">Elige…</option>${lists.map(l => `<option value="${l.id}" ${b.list === l.id ? 'selected' : ''}>${esc((l.emoji || '') + ' ' + l.name)}</option>`).join('')}</select></label>
    <label>Copia del día<select id="bkd">${b.dias === null ? '<option>Cargando…</option>' : (b.dias.length ? b.dias.map(d => `<option value="${d}" ${b.dia === d ? 'selected' : ''}>${fmtDate(d)}</option>`).join('') : '<option value="">No hay copias</option>')}</select></label>
      <button class="pill" data-act="bkLoad">Comparar</button>${faltan > 1 ? `<button class="pill" data-act="bkAll">↶ Restaurar las ${faltan} que faltan</button>` : ''}</div>${b.busy ? '<p class="hint">Cargando…</p>' : rows}</section>`;
}
document.addEventListener('change', e => {
  if (e.target.id === 'bkl') ui.hist.bk.list = e.target.value; else if (e.target.id === 'bkd') ui.hist.bk.dia = e.target.value;
});
async function bkCompare() {
  const b = ui.hist.bk; if (!b.list || !b.dia) return toast('Elige lista y día');
  b.busy = true; b.rows = null; renderMain();
  const [bk, cur] = await Promise.all([cloud.sb.rpc('backup_tareas', { p_dia: b.dia, p_list: b.list }), cloud.sb.from('tasks').select('id,data').eq('list_id', b.list)]);
  b.busy = false; if (bk.error) { b.rows = []; renderMain(); return toast('No se pudo leer la copia.'); }
  const now = new Map((cur.data || []).map(x => [x.id, x.data]));
  b.rows = (bk.data || []).filter(x => !now.has(x.id) || JSON.stringify(now.get(x.id)) !== JSON.stringify(x.data)).map(x => ({ id: x.id, list_id: x.list_id, data: x.data, cur: now.get(x.id), falta: !now.has(x.id) }));
  renderMain();
}
async function bkRestore(rows) {
  const { error } = await cloud.sb.from('tasks').upsert(rows.map(r => ({ id: r.id, list_id: r.list_id, data: r.data, updated_at: new Date().toISOString() })));
  if (error) return toast('No se pudo restaurar.');
  toast('↶ ' + rows.length + (rows.length > 1 ? ' tareas restauradas' : ' tarea restaurada')); const b = ui.hist.bk; b.rows = b.rows.filter(r => !rows.includes(r)); ui.hist.rows = null;
  setTimeout(() => { cloud.pull ? cloud.pull() : 0; renderMain(); }, 700);
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act="bkLoad"],[data-act="bkRestore"],[data-act="bkAll"]'); if (!b) return;
  const k = ui.hist?.bk; if (!k) return;
  if (b.dataset.act === 'bkLoad') bkCompare();
  else if (b.dataset.act === 'bkRestore') { const r = (k.rows || []).find(x => x.id === b.dataset.id); if (r && confirm('¿Restaurar «' + (r.data.title || 'la tarea') + '» a como estaba en la copia del ' + fmtDate(k.dia) + '?')) bkRestore([r]); }
  else if (b.dataset.act === 'bkAll') { const rs = (k.rows || []).filter(x => x.falta); if (rs.length && confirm('¿Restaurar las ' + rs.length + ' tareas que faltan en esta lista?')) bkRestore(rs); }
});
