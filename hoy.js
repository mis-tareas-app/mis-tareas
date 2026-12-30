'use strict';
/* ===== Vista "Hoy" (todo lo urgente en una pantalla), aviso de sincronización y atajo Ctrl+K ===== */
function renderHoy(m) {
  m.dataset.bg = 'none'; m.style.background = '';
  const t0 = today(), open = S.tasks.filter(t => !t.done && L(t.listId)), row = (t, lab, cls = '') => `<div class="xpl ${cls}" data-act="gOpen" data-l="${t.listId}" data-id="${t.id}"><b>${lab}</b><span>${esc(L(t.listId)?.name || '')}</span><em>${esc(t.title)}</em></div>`;
  const dl = d => { const n = dayDiff(d, t0); return n < 0 ? 'Atrasada ' + -n + ' d' : n === 0 ? 'Hoy' : n === 1 ? 'Mañana' : 'en ' + n + ' d'; };
  const exps = typeof expTasks === 'function' ? expTasks().filter(t => !t.done && t.exp?.plazo && dayDiff(t.exp.plazo, t0) <= 7).sort((a, b) => a.exp.plazo.localeCompare(b.exp.plazo)) : [];
  const due = open.filter(t => t.due && t.due <= t0 && !(typeof isExp === 'function' && isExp(L(t.listId)))).sort((a, b) => a.due.localeCompare(b.due));
  const rem = open.filter(t => (t.reminder || '').slice(0, 10) === t0 && !t.due);
  const md = typeof viewTasks === 'function' ? viewTasks('myday').filter(t => !t.done) : [];
  const gs = groups().find(g => /^suples?$/i.test(g.name.trim()));
  const urg = gs ? S.lists.filter(l => lgOf(l.id) === gs.id && (l.urg || 0) >= 3).map(l => ({ l, f: typeof faseInfo === 'function' ? faseInfo(l) : null })) : [];
  const card = (ti, sub, body, cls = '') => `<section class="excard ${cls}"><header><h3>${ti}</h3>${sub ? `<span>${sub}</span>` : ''}</header>${body || '<p class="hint">Nada pendiente 🎉</p>'}</section>`;
  m.innerHTML = `<div class="mhead noprint"><button class="burger" data-act="burger">☰</button><h1>🎯 Hoy<span class="sub">${new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}</span></h1></div>
  <div class="scroll exdash" id="scroll"><div class="exgrid">
    ${card('⚖️ Plazos de expedientes', 'vencidos y próximos 7 días', exps.map(t => row(t, dl(t.exp.plazo), dayDiff(t.exp.plazo, t0) < 0 ? 'over' : 'soon')).join(''), 'span3')}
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
    if (!off && bad < 6) { bar.hidden = true; return; }   // un fallo suelto no avisa: hace falta que dure unos 15 s
    bar.textContent = off ? '⚠ Sin conexión: tus cambios se guardan en este dispositivo y se enviarán al volver la conexión.'
      : '⚠ No se pudo sincronizar con la nube (' + String(cloud.lastErr || 'error').slice(0, 90) + '). Se reintenta solo; tus cambios están a salvo en este dispositivo.';
    bar.hidden = false;
  }, 2500);
})();
/* Ctrl+K / ⌘K: ir al buscador */
document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); document.body.classList.remove('noside'); $('#q')?.focus(); $('#q')?.select(); } });
