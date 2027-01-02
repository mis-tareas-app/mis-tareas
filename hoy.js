'use strict';
/* ===== Vista "Hoy" (todo lo urgente en una pantalla), aviso de sincronización y atajo Ctrl+K ===== */
function renderHoy(m) {
  m.dataset.bg = 'none'; m.style.background = '';
  const t0 = today(), open = S.tasks.filter(t => !t.done && L(t.listId)), row = (t, lab, cls = '') => `<div class="xpl ${cls}" data-act="gOpen" data-l="${t.listId}" data-id="${t.id}"><b>${lab}</b><span>${esc(L(t.listId)?.name || '')}</span><em>${esc(t.title)}</em></div>`;
  const dl = d => { const n = dayDiff(d, t0); return n < 0 ? 'Atrasada ' + -n + ' d' : n === 0 ? 'Hoy' : n === 1 ? 'Mañana' : 'en ' + n + ' d'; };
  const exps = typeof expTasks === 'function' ? expTasks().filter(t => !t.done && t.exp?.plazo && dayDiff(t.exp.plazo, t0) <= 7).sort((a, b) => a.exp.plazo.localeCompare(b.exp.plazo)) : [];
  const nxt = typeof expTasks === 'function' ? expTasks().filter(t => !t.done && (t.exp?.proxima || '').trim()).sort((a, b) => (a.exp.plazo || '9').localeCompare(b.exp.plazo || '9')) : [];
  const due = open.filter(t => t.due && t.due <= t0 && !(typeof isExp === 'function' && isExp(L(t.listId)))).sort((a, b) => a.due.localeCompare(b.due));
  const rem = open.filter(t => (t.reminder || '').slice(0, 10) === t0 && !t.due);
  const md = typeof viewTasks === 'function' ? viewTasks('myday').filter(t => !t.done) : [];
  const gs = groups().find(g => /^suples?$/i.test(g.name.trim()));
  const urg = gs ? S.lists.filter(l => lgOf(l.id) === gs.id && (l.urg || 0) >= 3).map(l => ({ l, f: typeof faseInfo === 'function' ? faseInfo(l) : null })) : [];
  const card = (ti, sub, body, cls = '') => `<section class="excard ${cls}"><header><h3>${ti}</h3>${sub ? `<span>${sub}</span>` : ''}</header>${body || '<p class="hint">Nada pendiente 🎉</p>'}</section>`;
  m.innerHTML = `<div class="mhead noprint"><button class="burger" data-act="burger">☰</button><h1>🎯 Hoy<span class="sub">${new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}</span></h1></div>
  <div class="scroll exdash" id="scroll"><div class="exgrid">
    ${card('🧭 Próximas acciones de expedientes', '', nxt.map(t => `<div class="xpl" data-act="gOpen" data-l="${t.listId}" data-id="${t.id}"><b>${t.exp.plazo ? dl(t.exp.plazo) : '·'}</b><span>${esc(L(t.listId)?.name || '')}</span><em>${esc(t.exp.proxima)}${t.exp.proxAt && dayDiff(t0, t.exp.proxAt) > 15 ? ` <span class="waitc">sin actualizar hace ${dayDiff(t0, t.exp.proxAt)} d</span>` : ''} — ${esc(t.title)}</em></div>`).join(''), 'span3')}
    ${card('⚖️ Plazos de expedientes', 'vencidos y próximos 7 días', exps.map(t => row(t, dl(t.exp.plazo), dayDiff(t.exp.plazo, t0) < 0 ? 'over' : 'soon').replace('</em>', (t.exp.proxima ? ' → ' + esc(t.exp.proxima) : '') + '</em>')).join(''), 'span3')}
    ${card('📌 Vencen hoy o atrasadas', open.length ? due.length + ' tareas' : '', due.slice(0, 25).map(t => row(t, dl(t.due), t.due < t0 ? 'over' : 'soon')).join('') + (due.length > 25 ? `<p class="hint">y ${due.length - 25} más (vista Planificado)</p>` : ''), 'span3')}
    ${card('⏰ Recordatorios de hoy', '', rem.map(t => row(t, (t.reminder || '').slice(11) || 'Hoy')).join(''), 'span3')}
    ${card('☀️ Mi día', '', md.slice(0, 20).map(t => row(t, t.due ? dl(t.due) : '·')).join(''), 'span3')}
    ${card('🚨 Suples de urgencia alta', '', urg.map(x => `<div class="xpl over" data-act="exOpen" data-l="${x.l.id}"><b>${x.f ? 'Fase ' + (x.f.fase + 1) : '·'}</b><span>${esc(x.l.emoji || '')}</span><em>${esc(x.l.name)}${x.f?.next ? ' — ' + esc(x.f.next.title) : ''}</em></div>`).join(''), 'span3')}
  </div></div>`;
}
/* Aviso visible: sin conexión real, o la sincronización falla de forma sostenida (se muestra el motivo) */
(() => {
  const bar = document.createElement('div'); bar.id = 'syncwarn'; bar.className = 'noprint'; bar.hidden = true; document.body.appendChild(bar);
  let bad = 0;
  setInterval(() => {
    const off = navigator.onLine === false, fail = /^(Sin conexi|Error al sincronizar)/.test(cloud?.status || '');
    bad = off || fail ? bad + 1 : 0;
    if (/^Almacenamiento/.test(cloud?.lastErr || '')) { bar.textContent = '⚠ Este dispositivo no puede guardar tus cambios (' + String(cloud.lastErr).slice(0, 90) + '). Libera espacio o descarga una copia en Ajustes → «Descargar copia completa».'; bar.hidden = false; return; }
    if (!off && bad < 6) { bar.hidden = true; return; }   // un fallo suelto no avisa: hace falta que dure unos 15 s
    bar.textContent = off ? '⚠ Sin conexión: tus cambios se guardan en este dispositivo y se enviarán al volver la conexión.'
      : '⚠ No se pudo sincronizar con la nube (' + String(cloud.lastErr || 'error').slice(0, 90) + '). Se reintenta solo; tus cambios están a salvo en este dispositivo.';
    bar.hidden = false;
  }, 2500);
})();
/* Ctrl+K / ⌘K: ir al buscador */
document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); document.body.classList.remove('noside'); $('#q')?.focus(); $('#q')?.select(); } });

/* ===== Estado de la sincronización ===== */
try { caches.keys().then(k => { window.__ver = k.filter(x => /^todo-v/.test(x)).join(', '); }); } catch { }
function renderSync(m) {
  m.dataset.bg = 'none'; m.style.background = '';
  const ago = ts => { if (!ts) return 'aún no en esta sesión'; const s = Math.round((Date.now() - ts) / 1000); return s < 60 ? 'hace ' + s + ' s' : s < 3600 ? 'hace ' + Math.round(s / 60) + ' min' : new Date(ts).toLocaleString('es-ES'); };
  const ver = window.__ver || '—';
  const pend = cloud.pending ? cloud.pending() : 0, off = navigator.onLine === false;
  const row = (k, v, cls = '') => `<div class="srow"><span>${k}</span><b class="${cls}">${v}</b></div>`;
  m.innerHTML = `<div class="mhead noprint"><button class="burger" data-act="burger">☰</button><h1>🔄 Estado de la sincronización</h1></div>
  <div class="scroll exdash" id="scroll"><section class="excard span3"><header><h3>Ahora mismo</h3></header>
    ${row('Estado', esc(cloud.status || (cloud.on ? '—' : 'Sin nube (solo este dispositivo)')), /^Sincronizado/.test(cloud.status || '') ? 'ok' : 'bad')}
    ${row('Red del dispositivo', off ? 'Sin red' : 'Con red', off ? 'bad' : 'ok')}
    ${row('Última sincronización correcta', ago(cloud.lastOk))}
    ${row('Cambios pendientes de enviar', String(pend), pend ? 'bad' : 'ok')}
    ${row('Último error', esc(cloud.lastErr || 'ninguno'), cloud.lastErr ? 'bad' : 'ok')}
    ${row('Cuenta', esc(cloud.me || '—'))}${row('Versión de la app', esc(ver))}
    ${row('Tareas / listas en este dispositivo', S.tasks.length + ' / ' + S.lists.length)}
    <div class="xacts"><button class="pill" data-act="syncNow">↻ Reintentar ahora</button><button class="pill" data-act="syncReload">⟳ Actualizar la app (borra la caché y recarga)</button><button class="pill" data-act="syncFull">⇩ Forzar descarga completa</button></div>
    <div id="stoInfo"></div>
    <p class="hint">«Actualizar la app» no borra tus datos: solo descarga de nuevo el programa. Si el móvil se queda con una versión vieja, es lo que arregla. «Forzar descarga completa» vuelve a bajar todas las tareas de la nube (úsalo si ves algo distinto en otro dispositivo).</p></section></div>`;
  navigator.storage?.estimate?.().then(e => { const el = m.querySelector('#stoInfo'); if (!el) return; const mb = n => (n / 1048576).toFixed(1) + ' MB'; el.innerHTML = row('Espacio usado por la app en este dispositivo', mb(e.usage || 0) + ' de ' + mb(e.quota || 0), (e.usage || 0) > (e.quota || 1) * 0.8 ? 'bad' : 'ok'); }).catch(() => { });
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-act="syncNow"],[data-act="syncReload"],[data-act="syncFull"],#syncwarn'); if (!b) return;
  if (b.id === 'syncwarn') { ui.view = 'sync'; ui.sel = null; render(); return; }
  if (b.dataset.act === 'syncFull') { toast('Descargando todo desde la nube…'); try { await cloud._test.pull(true); } catch (err) { toast('No se pudo: ' + (err.message || err)); return; } if (ui.view === 'sync') renderMain(); toast('✓ Descarga completa: ' + S.tasks.length + ' tareas'); }
  else if (b.dataset.act === 'syncNow') { toast('Sincronizando…'); await cloud.retryNow?.(); if (ui.view === 'sync') renderMain(); toast(/^Sincronizado/.test(cloud.status) ? '✓ Sincronizado' : 'Sigue sin sincronizar: ' + (cloud.lastErr || '')); }
  else { if (cloud.pending?.() && !confirm('Hay ' + cloud.pending() + ' cambios sin enviar. Si actualizas ahora se envían antes de recargar. ¿Seguir?')) return; try { await cloud.retryNow?.(); } catch { } for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister(); for (const k of await caches.keys()) await caches.delete(k); location.reload(); }
});

/* ===== Barra inferior en el móvil ===== */
(() => {
  const nb = document.createElement('nav'); nb.id = 'botnav'; nb.className = 'noprint';
  nb.innerHTML = '<button data-bn="hoy">🎯<span>Hoy</span></button><button data-bn="listas">☰<span>Listas</span></button><button data-bn="buscar">🔍<span>Buscar</span></button><button data-bn="nuevo">＋<span>Añadir</span></button>';
  document.body.appendChild(nb);
  nb.addEventListener('click', e => { const b = e.target.closest('[data-bn]'); if (!b) return; const k = b.dataset.bn;
    if (k === 'hoy') { ui.view = 'hoy'; ui.sel = null; document.body.classList.remove('side'); render(); }
    else if (k === 'listas') { if (S.settings.style === 'rem') { ui.view = 'home'; ui.sel = null; document.body.classList.remove('side'); render(); } else document.body.classList.toggle('side'); }
    else if (k === 'buscar') { document.body.classList.add('side'); document.body.classList.remove('noside'); setTimeout(() => { $('#q')?.focus(); }, 80); }
    else { const l = L((ui.view || '').replace('list:', '')); if (l && typeof isExp === 'function' && isExp(l)) { document.querySelector('[data-act="expNew"]')?.click(); } else { if (!$('#addIn')) { ui.view = 'myday'; ui.sel = null; render(); } setTimeout(() => $('#addIn')?.focus(), 60); } } });
})();

/* ===== Autocomprobación: abre /?selftest=1 y comprueba que las vistas principales se dibujan ===== */
(() => {
  if (!/[?&]selftest=1/.test(location.search)) return;
  const run = () => {
    const res = [], keep = { view: ui.view, sel: ui.sel }, t = (n, f) => { try { const r = f(); res.push([n, r !== false, r === false ? 'falso' : '']); } catch (e) { res.push([n, false, String(e).slice(0, 80)]); } };
    const views = ['myday', 'important', 'urgent', 'planned', 'week', 'waiting', 'all', 'hoy', 'exec', 'hist', 'gantt', 'dash', 'cal', 'sync', 'home'];
    views.forEach(v => t('vista ' + v, () => { ui.view = v; ui.sel = null; render(); return document.querySelector('#main').innerText.length > 20; }));
    S.lists.filter(l => typeof isExp === 'function' && isExp(l)).forEach(l => t('lista exp ' + l.name, () => { ui.view = 'list:' + l.id; render(); return !!document.querySelector('.xtb'); }));
    t('título expediente', () => expTitle({ listId: S.lists[0].id, exp: { ...EXP0, id: 'X', ape: 'a', nom: 'b', asunto: 'c' } }) === 'X · A, b · c');
    t('csv parse', () => xCsvParse('a;b\r\n"1;2";3\r\n')[1][0] === '1;2');
    t('sincronización', () => !cloud.on || /^Sincroniz/.test(cloud.status || ''));
    ui.view = keep.view; ui.sel = keep.sel; render();
    const bad = res.filter(r => !r[1]), box = document.createElement('pre');
    box.id = 'selftest'; box.style.cssText = 'position:fixed;inset:20px;z-index:99999;background:#fff;color:#000;padding:16px;overflow:auto;font:13px/1.5 monospace;border:3px solid ' + (bad.length ? '#d32f2f' : '#2e7d32');
    box.textContent = (bad.length ? 'FALLAN ' + bad.length + ' de ' + res.length : 'TODO OK (' + res.length + ' comprobaciones)') + '\n\n' + res.map(r => (r[1] ? '✔ ' : '✘ ') + r[0] + (r[2] ? ' — ' + r[2] : '')).join('\n');
    document.body.appendChild(box); window.__selftest = { total: res.length, bad: bad.map(r => r[0] + ' ' + r[2]) };
  };
  let n = 0; const iv = setInterval(() => { n++; if ((S.lists.length && (!cloud.on || /^Sincroniz/.test(cloud.status || ''))) || n > 40) { clearInterval(iv); run(); } }, 500);
})();

/* ===== Tamaño de letra (por dispositivo) ===== */
try { applyFont(); } catch { }

/* ===== Selección múltiple en cualquier lista: mover, completar, cambiar fecha ===== */
(() => {
  const bar = document.createElement('div'); bar.id = 'bbar'; bar.className = 'noprint'; bar.hidden = true; document.body.appendChild(bar);
  let lastView = null;
  const sel = () => (ui.selIds ||= []);
  const draw = () => {
    if (!ui.selMode || !sel().length) { bar.hidden = true; return; }
    const ls = S.lists.slice().sort((a, b) => a.name.localeCompare(b.name, 'es'));
    bar.innerHTML = `<b>${sel().length} seleccionadas</b><label>Mover a <select id="bmv"><option value="">—</option>${ls.map(l => `<option value="${l.id}">${esc((l.emoji || '') + ' ' + l.name)}</option>`).join('')}</select></label>
      <label>Fecha <input type="date" id="bdue"></label><button class="pill" data-act="bdone">✓ Completar</button><button class="pill" data-act="bclr">Quitar selección</button>`;
    bar.hidden = false;
  };
  setInterval(() => { if (ui.view !== lastView) { lastView = ui.view; if (ui.selMode) { ui.selMode = false; ui.selIds = []; renderMain(); } } if (!ui.selMode) bar.hidden = true; }, 600);
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-act="selMode"],[data-act="bdone"],[data-act="bclr"]'); if (!b) return;
    if (b.dataset.act === 'selMode') { ui.selMode = !ui.selMode; ui.selIds = []; renderMain(); draw(); }
    else if (b.dataset.act === 'bclr') { ui.selIds = []; renderMain(); draw(); }
    else { const ts = sel().map(T).filter(t => t && !t.done); _quietDone = true; ts.forEach(toggleDone); _quietDone = false; ui.selIds = []; toast('✓ ' + ts.length + ' completadas'); renderMain(); draw(); }
  });
  document.addEventListener('change', e => {
    const t0 = e.target;
    if (t0.dataset?.bsel) { const a = sel(), i = a.indexOf(t0.dataset.bsel); if (t0.checked && i < 0) a.push(t0.dataset.bsel); else if (!t0.checked && i >= 0) a.splice(i, 1); draw(); }
    else if (t0.id === 'bmv' && t0.value) { const ts = sel().map(T).filter(Boolean), dest = L(t0.value); if (!dest || !confirm('¿Mover ' + ts.length + ' tareas a «' + dest.name + '»?')) { t0.value = ''; return; } ts.forEach(t => { t.listId = dest.id; }); save(); ui.selIds = []; toast('➜ ' + ts.length + ' tareas movidas a ' + dest.name); renderMain(); renderSide(); draw(); }
    else if (t0.id === 'bdue' && t0.value) { const ts = sel().map(T).filter(Boolean); ts.forEach(t => { t.due = t0.value; }); save(); ui.selIds = []; toast('📅 Fecha cambiada en ' + ts.length + ' tareas'); renderMain(); draw(); }
  });
})();

/* ===== Papelera (30 días, solo en este dispositivo) ===== */
function renderTrash(m) {
  m.dataset.bg = 'none'; m.style.background = '';
  const lim = Date.now() - 30 * 864e5, a = trashGet().filter(x => x.at > lim).reverse();
  m.innerHTML = `<div class="mhead noprint"><button class="burger" data-act="burger">☰</button><h1>🗑 Papelera</h1></div>
  <div class="scroll exdash" id="scroll"><section class="excard span3"><header><h3>Tareas eliminadas</h3><span>${a.length} · se guardan 30 días en este dispositivo</span></header>
  ${a.map(x => `<div class="xpl" style="grid-template-columns:130px 1fr auto"><b>${new Date(x.at).toLocaleDateString('es-ES')}</b><em>${esc(x.t.title || '(sin título)')} <span>${esc(L(x.t.listId)?.name || 'lista eliminada')}</span></em>${L(x.t.listId) ? `<button class="pill" data-act="trashRestore" data-at="${x.at}">↶ Recuperar</button>` : ''}</div>`).join('') || '<p class="hint">La papelera está vacía.</p>'}
  ${a.length ? '<div class="xacts"><button class="pill" data-act="trashEmpty">Vaciar papelera</button></div>' : ''}</section>
  <section class="excard span3"><header><h3>Borradas desde cualquier dispositivo</h3><span>registro de la nube, 30 días</span></header>${trashCloudHtml(a)}</section></div>`;
  if (ui.trashCloud === undefined) trashCloudLoad();
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act="trashRestore"],[data-act="trashEmpty"]'); if (!b) return;
  if (b.dataset.act === 'trashEmpty') { if (confirm('¿Vaciar la papelera? Ya no se podrán recuperar.')) { localStorage.removeItem('mt_trash'); renderMain(); } return; }
  const all = trashGet(), i = all.findIndex(x => String(x.at) === b.dataset.at); if (i < 0) return;
  const t = all[i].t; all.splice(i, 1); localStorage.setItem('mt_trash', JSON.stringify(all));
  if (!S.tasks.some(x => x.id === t.id)) { S.tasks.push(normTask(t)); save(); queueSync(t.id); }
  toast('↶ Recuperada: ' + (t.title || 'tarea')); render();
});

async function trashCloudLoad() {
  ui.trashCloud = null;
  if (!cloud.on || !cloud.sb) { ui.trashCloud = []; return; }
  const since = new Date(Date.now() - 30 * 864e5).toISOString();
  const { data, error } = await cloud.sb.from('task_log').select('id,at,task_id,list_id,by_user,by_email,old_data').is('new_data', null).gte('at', since).order('at', { ascending: false }).limit(200);
  ui.trashCloud = error ? [] : (data || []); if (ui.view === 'trash') renderMain();
}
function trashCloudHtml(local) {
  const c = ui.trashCloud; if (c === null || c === undefined) return '<p class="hint">Cargando…</p>';
  const skip = new Set(local.map(x => x.t.id)), seen = new Set();
  const rows = c.filter(r => r.old_data && !S.tasks.some(t => t.id === r.task_id) && !skip.has(r.task_id) && !seen.has(r.task_id) && seen.add(r.task_id));
  return rows.map(r => `<div class="xpl" style="grid-template-columns:130px 1fr auto"><b>${new Date(r.at).toLocaleDateString('es-ES')}</b><em>${esc(r.old_data.title || '(sin título)')} <span>${esc(L(r.list_id)?.name || 'lista eliminada')} · ${r.by_user && r.by_user === cloud.meId ? 'tú' : r.by_email ? esc(nameOf(r.by_email)) : '—'}</span></em>${L(r.list_id) ? `<button class="pill" data-act="trashCloudRestore" data-id="${r.id}">↶ Recuperar</button>` : ''}</div>`).join('') || '<p class="hint">Nada borrado en los últimos 30 días.</p>';
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-act="trashCloudRestore"]'); if (!b) return;
  const r = (ui.trashCloud || []).find(x => String(x.id) === b.dataset.id); if (!r) return;
  const { error } = await cloud.sb.from('tasks').upsert({ id: r.task_id, list_id: r.list_id, data: r.old_data, updated_at: new Date().toISOString() });
  if (error) return toast('No se pudo recuperar.');
  toast('↶ Recuperada: ' + (r.old_data.title || 'tarea')); ui.trashCloud = undefined; setTimeout(() => { cloud.pull?.(); renderMain(); }, 700);
});

/* ===== Ayuda dentro de la app ===== */
function renderHelp(m) {
  m.dataset.bg = 'none'; m.style.background = '';
  const sec = (t, items) => `<section class="excard"><header><h3>${t}</h3></header><ul style="margin:6px 0 2px;padding-left:18px;line-height:1.6">${items.map(i => `<li>${i}</li>`).join('')}</ul></section>`;
  m.innerHTML = `<div class="mhead noprint"><button class="burger" data-act="burger">☰</button><h1>❓ Ayuda<span class="sub">lo esencial de Mis Tareas</span></h1></div>
  <div class="scroll" id="scroll"><div class="exdash" style="display:grid;gap:14px;max-width:860px">
  ${sec('Vistas del menú', [
    '<b>Mi día, Importante, Urgente</b>: lo que marcas a mano o tiene urgencia.',
    '<b>Planificado / Esta semana</b>: tareas con fecha de vencimiento o de recordatorio.',
    '<b>🎯 Hoy</b>: plazos de expedientes, vencidas, recordatorios y próximas acciones.',
    '<b>Fases y Suples</b>: tablero y gráficas de las supletorias (arrastra una tarjeta para cambiarla de fase).',
    '<b>Dashboard ejecutivo</b>: resumen del grupo SUPLES con filtros de dirección, fase, urgencia y prioridad.',
    '<b>Historial de cambios</b>: quién cambió qué, con «Deshacer». Guarda 45 días.',
    '<b>🗑 Papelera</b>: lo borrado en los últimos 30 días, también desde otros dispositivos.'])}
  ${sec('Filtros en el menú lateral', [
    'Cada grupo de listas tiene filas de chips para filtrar por <b>dirección</b>, <b>urgencia</b> (🚨) y <b>prioridad</b> (⚑). Se combinan entre sí.',
    'El botón ⚲ del grupo abre lo mismo como menú y se resalta cuando hay un filtro puesto. El botón ↕ ordena las listas del grupo.'])}
  ${sec('Buscar', [
    '<b>/</b> o <b>Ctrl+K</b> abre el buscador. <b>N</b> crea una tarea nueva.',
    'Búsqueda por campo (sin espacios en el valor): <code>nrec:437</code>, <code>ape:garcia</code>, <code>estado:sentencia</code>, <code>lista:reclamaciones</code>. Campos: id, nrec, ape, nom, proc, tipo, asunto, organo, estado, sentido, actserv, proxima, lista.'])}
  ${sec('Expedientes', [
    'Las listas de RECLAMACIONES, RECURSOS y ESCR/INF/RESOL son de expedientes: tabla, ficha, filtros por estado y sentido, selección múltiple y exportar a Excel o PDF.',
    'El <b>plazo límite</b> se pone en rojo si venció y en naranja si faltan 7 días o menos. No se calcula solo: lo escribes tú.',
    'La <b>próxima acción</b> sale en Hoy y se marca si lleva más de 15 días sin actualizar.',
    'En la ficha: <b>🖨 Ficha PDF</b>, <b>📝 Word</b> (alegaciones, remisión, informe; lo amarillo entre corchetes lo rellenas tú) y <b>📦 Expediente completo</b>.',
    '<b>📅 Calendario</b> descarga un .ics con plazos y vistas. <b>📊 Informe</b> lo imprime o te lo envía por correo. Cada lunes llega uno automático a tu Gmail.'])}
  ${sec('Compartir y colaborar', [
    'Desde ⋯ → Compartir lista puedes añadir personas. Cada lista tiene <b>💬 Chat</b> y cada tarea admite comentarios; escribe <b>@</b> para mencionar a alguien.',
    'No escribas datos personales de empleados en chats ni comentarios.'])}
  ${sec('Copias de seguridad', [
    'Cada domingo llega una copia por correo y cada noche se guarda una en la nube (14 días).',
    'Ajustes → «Copia de seguridad» descarga un JSON con todo. Contiene datos personales de empleados: guárdalo en un sitio privado.'])}
  ${sec('En el móvil', [
    'Instala la app desde el navegador («Añadir a pantalla de inicio»). Abajo tienes Hoy, Listas, Buscar y Añadir.',
    'Si la sincronización falla, toca el estado del menú: verás el último error y el botón Reintentar o Actualizar la app.'])}
  </div></div>`;
}

/* ===== Estilo «Recordatorios de Apple»: pantalla de inicio de listas y deslizar tareas ===== */
const REMT = [['myday', 'Hoy', '#007aff', '☀️'], ['planned', 'Programados', '#ff3b30', '🗓️'], ['all', 'Todos', '#636366', '🗂️'], ['important', 'Marcados', '#ff9500', '🚩'], ['urgent', 'Urgente', '#af52de', '🚨'], ['waiting', 'En espera', '#34c759', '⏸']];
const REMC = Object.fromEntries(REMT.map(x => [x[0], x[2]])); REMC.week = '#ff3b30'; REMC.mine = '#5856d6';
function renderHome(m) {
  m.dataset.bg = 'none'; m.style.background = '';
  const lrow = l => `<button class="hl" data-act="view" data-v="list:${l.id}" style="--lc:${esc(l.color || '#007aff')}"><span class="hdot">${esc(l.emoji || '☰')}</span><span class="hnm">${esc(l.name)}</span><span class="hct">${count('list:' + l.id) || ''}</span></button>`;
  const gs = groups(), lone = S.lists.filter(l => !gs.some(g => g.id === lgOf(l.id)));
  const grp = gs.map(g => { const ls = S.lists.filter(l => lgOf(l.id) === g.id); if (!ls.length) return ''; const n = ls.reduce((a, l) => a + count('list:' + l.id), 0); return `<details class="hgr"><summary><span>${esc(g.name)}</span><span class="hct">${n || ''}</span></summary><div class="hlists">${ls.map(lrow).join('')}</div></details>`; }).join('');
  const mr = (act, v, ic, nm) => `<button class="hl hm" data-act="${act}" ${v ? `data-v="${v}"` : ''} style="--lc:#8e8e93"><span class="hdot">${ic}</span><span class="hnm">${nm}</span></button>`;
  const mas = [mr('view', 'hoy', '🎯', 'Hoy (resumen)'), mr('view', 'dash', '📊', 'Panel e informes'), mr('view', 'cal', '📅', 'Calendario'), mr('view', 'exec', '🏛', 'Dashboard ejecutivo'), mr('view', 'fases', '🧭', 'Fases de supletorias'), mr('view', 'suples', '📋', 'Suples'), cloud.on ? mr('view', 'hist', '🕘', 'Historial de cambios') : '', mr('view', 'trash', '🗑', 'Papelera'), mr('view', 'help', '❓', 'Ayuda'), mr('templates', '', '📄', 'Plantillas'), mr('settings', '', '⚙️', 'Ajustes y Google Calendar'), mr('newList', '', '＋', 'Nueva lista'), mr('menuFull', '', '☰', 'Menú completo')].join('');
  m.innerHTML = `<div class="mhead"><button class="burger" data-act="menuFull">☰</button><h1>Listas</h1></div>
    <div class="scroll home" id="scroll"><div class="htiles">${REMT.map(([v, n, c, i]) => `<button class="htile" data-act="view" data-v="${v}" style="--tc:${c}"><span class="hic">${i}</span><b>${count(v) || 0}</b><span class="hn">${n}</span></button>`).join('')}</div>
    <div class="hgt">Mis listas</div>${lone.length ? `<div class="hlists">${lone.map(lrow).join('')}</div>` : ''}${grp}
    <div class="hgt">Más</div><div class="hlists">${mas}</div></div>`;
}
(() => {
  let sw = null, moved = false, open = null;
  const rem = () => S.settings.style === 'rem';
  const close = () => { if (!open) return; const r = open; open = null; r.style.transform = ''; setTimeout(() => r.classList.remove('swopen'), 220); };
  document.addEventListener('pointerdown', e => {
    if (!rem() || e.pointerType === 'mouse') return;
    const r = e.target.closest('#main .task[data-id]'); if (open && r !== open) close();
    if (!r || e.target.closest('.swa')) return;
    sw = { r, x: e.clientX, y: e.clientY, base: r === open ? -150 : 0, dx: 0, on: false };
  });
  document.addEventListener('pointermove', e => {
    if (!sw) return; const dx = e.clientX - sw.x, dy = e.clientY - sw.y;
    if (!sw.on) { if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.5) { sw.on = true; sw.r.classList.add('swopen'); sw.r.style.transition = 'none'; } else { if (Math.abs(dy) > 10) sw = null; return; } }
    sw.dx = Math.max(-150, Math.min(0, sw.base + dx)); sw.r.style.transform = `translateX(${sw.dx}px)`;
  });
  const end = () => {
    if (!sw) return; const s = sw; sw = null; if (!s.on) return;
    moved = true; setTimeout(() => { moved = false; }, 350); s.r.style.transition = '';
    if (s.dx < -70) { s.r.style.transform = 'translateX(-150px)'; open = s.r; } else { s.r.style.transform = ''; if (open === s.r) open = null; setTimeout(() => s.r.classList.remove('swopen'), 220); }
  };
  document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
  document.addEventListener('click', e => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);
})();
