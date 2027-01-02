'use strict';
/* ===== Dashboard ejecutivo ===== */
const exCfg = () => (ui.ex ||= { dir: '', urg: '', fase: '', open: {} });
const exName = e => { const c = [...(S.settings.equipo || []), ...(typeof gcon !== 'undefined' ? gcon.list : [])].find(x => x.e === e && x.n); return c ? c.n : nameOf(e); };
const exPct = (a, b) => b ? Math.round(a / b * 100) : 0;
function exData(noFase) {
  const c = exCfg(), t0 = today(), t7 = addDays(t0, 7);
  const gs = groups().find(g => /^suples?$/i.test(g.name.trim())), lists = S.lists.filter(l => (gs ? lgOf(l.id) === gs.id : !!faseInfo(l)) && (!c.dir || (l.dir || '') === (c.dir === '__none' ? '' : c.dir)) && (c.urg === '' || (l.urg || 0) === +c.urg) && (!c.prio || (c.prio === '__none' ? !prioN(l) : String(prioN(l)) === c.prio)) && (noFase || c.fase === '' || faseInfo(l)?.fase === +c.fase));
  const ids = new Set(lists.map(l => l.id)), ts = S.tasks.filter(t => ids.has(t.listId)), pend = ts.filter(t => !t.done);
  const su = lists.map(l => ({ l, f: faseInfo(l) })).filter(x => x.f);
  const suT = ts.filter(t => su.some(x => x.l.id === t.listId) && codeOf(t));
  return {
    lists, ts, pend, su, suDone: suT.filter(t => t.done).length, suTot: suT.length,
    late: pend.filter(t => t.due && t.due < t0), week: pend.filter(t => t.due && t.due >= t0 && t.due <= t7), wait: pend.filter(t => t.wait),
  };
}
const exBar = (pct, col, h = 8) => `<div class="exbar" style="height:${h}px"><i style="width:${Math.max(pct, pct ? 2 : 0)}%;background:${col}"></i></div>`;
function exKpi(v, label, sub, tone = '') { return `<div class="exk ${tone}"><b>${v}</b><span>${label}</span>${sub ? `<em>${sub}</em>` : ''}</div>`; }
const exCard = (title, sub, body, cls = '') => `<section class="excard ${cls}"><header><h3>${title}</h3>${sub ? `<span>${sub}</span>` : ''}</header>${body}</section>`;

function renderExec(m) {
  m.dataset.bg = 'none'; m.style.background = '';
  const d = exData(), dB = exData(true), c = exCfg(), t0 = today();
  const avance = exPct(d.suDone, d.suTot), pub = d.su.filter(x => x.f.fase === FASES.length - 1).length;
  const chipD = (v, txt, col) => `<button class="dch ${c.dir === v ? 'on' : ''}" data-act="exf" data-k="dir" data-v="${esc(v)}" style="--dc:${col}">${esc(txt)}</button>`;
  const chipU = (v, txt, col) => `<button class="dch ${String(c.urg) === String(v) ? 'on' : ''}" data-act="exf" data-k="urg" data-v="${v}" style="--dc:${col}">${esc(txt)}</button>`;
  const chipP = (v, txt, col) => `<button class="dch ${(c.prio || '') === v ? 'on' : ''}" data-act="exf" data-k="prio" data-v="${esc(v)}" style="--dc:${col}">${esc(txt)}</button>`;
  const pv = prioVals(S.lists.filter(l => { const g = groups().find(x => /^suples?$/i.test(x.name.trim())); return g ? lgOf(l.id) === g.id : !!faseInfo(l); }));
  const chipF = (v, txt, col) => `<button class="dch ${String(c.fase) === v ? 'on' : ''}" data-act="exf" data-k="fase" data-v="${v}" style="--dc:${col}">${esc(txt)}</button>`;
  const filtros = `<div class="exfl"><span>Dirección</span><div class="exfc">${chipD('', 'Todas', '#64748b')}${DIRS.map((x, i) => chipD(x, DIRSHORT[i], DIRCOL[i])).join('')}${chipD('__none', 'Sin dirección', '#94a3b8')}</div></div>
    <div class="exfl"><span>Fase</span><div class="exfc">${chipF('', 'Todas', '#64748b')}${FASES.map((f, i) => chipF(String(i), (i + 1) + ' · ' + f[0].replace(/^(Pendiente de|Resolución de)\s*/, '').slice(0, 26), f[2])).join('')}</div></div>
    <div class="exfl"><span>Urgencia</span><div class="exfc">${chipU('', 'Todas', '#64748b')}${URGS.map(u => chipU(u[0], u[1], u[2])).join('')}</div></div>
    ${pv.length ? `<div class="exfl"><span>Prioridad</span><div class="exfc">${chipP('', 'Todas', '#64748b')}${pv.map(n => chipP(String(n), '⚑ ' + n, '#7c3aed')).join('')}${chipP('__none', 'Sin prioridad', '#94a3b8')}</div></div>` : ''}`;

  // Pipeline de fases (nº de listas por fase)
  const maxF = Math.max(1, ...FASES.map((_, i) => dB.su.filter(x => x.f.fase === i).length));
  const pipeline = FASES.map((f, i) => {
    const xs = dB.su.filter(x => x.f.fase === i), pc = exPct(xs.reduce((a, x) => a + x.f.done, 0), xs.reduce((a, x) => a + x.f.total, 0));
    return `<div class="exrow clk ${c.fase === String(i) ? 'sel' : ''}" data-act="exf" data-k="fase" data-v="${i}" title="${esc(f[0])}: ${xs.length} listas · ${pc}% de sus tareas hechas"><div class="exlb"><b style="background:${f[2]};color:${f[3]}">${i + 1}</b><span>${esc(f[0])}</span></div>${exBar(xs.length / maxF * 100, f[2], 10)}<div class="exv">${xs.length}</div></div>`;
  }).join('');

  // Por dirección
  const porDir = [...DIRS, ''].map((x, i) => {
    const ls = d.lists.filter(l => (l.dir || '') === x); if (!ls.length) return '';
    const ids = new Set(ls.map(l => l.id)), tt = d.ts.filter(t => ids.has(t.listId)), dn = tt.filter(t => t.done).length, lt = tt.filter(t => !t.done && t.due && t.due < t0).length, col = x ? dirCol(x) : '#94a3b8';
    return `<div class="exrow" title="${esc(x || 'Sin dirección: ' + ls.map(l => l.name).join(', '))}"><div class="exlb"><i class="exdot" style="background:${col}"></i><span>${esc(x ? dirShort(x) : 'Sin dirección')}</span></div>${exBar(exPct(dn, tt.length), col, 10)}<div class="exv">${exPct(dn, tt.length)}%<small>${ls.length} listas${lt ? ` · <u>${lt} atras.</u>` : ''}</small></div></div>${x ? '' : `<p class="exnd">${ls.map(l => esc((l.emoji || '') + ' ' + l.name)).join(' · ')}</p>`}`;
  }).join('') || '<p class="hint">Sin datos con estos filtros.</p>';

  // Urgencia
  const maxU = Math.max(1, ...URGS.map(u => d.lists.filter(l => (l.urg || 0) === u[0]).length));
  const urg = URGS.map(u => { const n = d.lists.filter(l => (l.urg || 0) === u[0]).length; return `<div class="exrow"><div class="exlb"><i class="exdot" style="background:${u[2]}"></i><span>${u[1]}</span></div>${exBar(n / maxU * 100, u[2], 10)}<div class="exv">${n}</div></div>`; }).join('');

  // Próximos vencimientos (14 días)
  const labels = ['Atras.'], v = [d.late.length], cols = ['var(--viz-late)'];
  for (let i = 0; i < 14; i++) { const dt = addDays(t0, i); labels.push(i === 0 ? 'Hoy' : parseD(dt).toLocaleDateString('es-ES', { day: 'numeric', month: 'numeric' })); v.push(d.pend.filter(t => t.due === dt).length); cols.push('var(--viz-s1)'); }
  const venc = columns(labels, [{ n: 'Tareas', v, c: 'var(--viz-s1)' }], { colors: cols, label: 'Tareas que vencen cada día' });

  // Requiere atención: listas de suples con más urgencia y más tiempo sin avanzar
  const aten = d.su.filter(x => x.f.next).map(x => ({ ...x, dias: x.f.last ? dayDiff(t0, ymd(new Date(x.f.last))) : 999, u: x.l.urg || 0, cm: S.tasks.find(t => t.listId === x.l.id && t.cmt && !t.done)?.cmt || '' }))
    .sort((a, b) => b.u - a.u || b.dias - a.dias).slice(0, 12);
  const exTr = x => `<tr data-act="exOpen" data-l="${x.l.id}"><td><span class="lchip" style="--lc:${esc(x.l.color || '#888')}">${esc(x.l.emoji || '')} ${esc(x.l.name)}</span>${x.u ? ` <span class="exu" style="--c:${URGS[x.u][2]}">🚨 ${URGS[x.u][1]}</span>` : ''}</td><td>${x.l.dir ? dirChip(x.l.dir) : '–'}</td><td><span class="exph" style="--c:${FASES[x.f.fase][2]}">${x.f.fase + 1}</span></td><td>${x.f.next ? esc(x.f.next.title.replace(/^\s*[A-K]\s*\.\s*\d*\s*\.?\s*-\s*/, '')) : '<i>Completada</i>'}${x.f.next?.wait ? ` <span class="waitc">⏸ ${esc(x.f.next.wait)}</span>` : ''}${x.cm ? ` <span class="waitc cmtc">📝 ${esc(x.cm)}</span>` : ''}</td><td class="${x.dias > 14 && x.dias < 999 ? 'over' : ''}">${x.dias === 999 ? '—' : x.dias + ' d'}</td><td class="pc">${exBar(x.f.pct, 'var(--accent)', 6)}<span>${x.f.pct}%</span></td></tr>`;
  const exTb = rows => `<div class="tw"><table class="extb"><thead><tr><th>Lista</th><th>Dirección</th><th>Fase</th><th>Siguiente paso</th><th>Sin avance</th><th>Avance</th></tr></thead><tbody>${rows.map(exTr).join('')}</tbody></table></div>`;
  const tabla = aten.length ? exTb(aten) : '<p class="hint">No hay listas de suples con pasos pendientes con estos filtros.</p>';
  const decor = x => ({ ...x, dias: x.f.last ? dayDiff(t0, ymd(new Date(x.f.last))) : 999, u: x.l.urg || 0, cm: S.tasks.find(t => t.listId === x.l.id && t.cmt && !t.done)?.cmt || '' });
  const porFase = FASES.map((f, i) => ({ f, i, xs: d.su.filter(x => x.f.fase === i).map(decor).sort((a, b) => b.dias - a.dias) })).filter(g => g.xs.length)
    .map(g => `<details class="exfd" data-i="${g.i}" ${c.fase !== '' || (c.open || {})[g.i] ? 'open' : ''}><summary class="exfh"><span class="exph" style="--c:${g.f[2]}">${g.i + 1}</span>${esc(g.f[0])} <em>${g.xs.length} listas</em></summary>${exTb(g.xs)}</details>`).join('') || '<p class="hint">No hay listas en esta fase con estos filtros.</p>';
  const cardFase = exCard(c.fase === '' ? 'Listas por fase' : 'Listas en la fase ' + (+c.fase + 1), c.fase === '' ? 'pulsa una fase para desplegar sus listas' : 'pulsa una fila para abrir la lista', porFase, 'span3');

  // Carga por persona
  const pers = new Map(); d.pend.forEach(t => t.assignees.forEach(a => pers.set(a.email, (pers.get(a.email) || 0) + 1)));
  const topP = [...pers.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8), maxP = Math.max(1, ...topP.map(x => x[1]));
  const carga = topP.length ? topP.map(([e, n]) => `<div class="exrow"><div class="exlb"><span>${esc(exName(e))}</span></div>${exBar(n / maxP * 100, 'var(--viz-s1)', 10)}<div class="exv">${n}</div></div>`).join('') : '<p class="hint">Aún no hay tareas pendientes asignadas.</p>';

  m.innerHTML = `<div class="mhead noprint"><button class="burger" data-act="burger">☰</button><h1>🏛 Dashboard ejecutivo<span class="sub">Grupo SUPLES · ${d.lists.length} listas · ${d.ts.length} tareas</span></h1><div class="tools"><button data-act="exMail">✉ Enviarme resumen</button><button data-act="exPrint">🖨 PDF</button></div></div>
  <div class="scroll exdash" id="scroll">
    <div class="exhero"><div class="exti"><h2>Resumen de situación</h2><span>${new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span></div>
      <div class="exks">${exKpi(d.su.length, 'Listas de suples', `${pub} con resolución publicada`)}${exKpi(avance + '%', 'Avance global', `${d.suDone} de ${d.suTot} pasos`)}${exKpi(d.pend.length, 'Tareas pendientes', `${d.wait.length} en espera`)}${exKpi(d.late.length, 'Atrasadas', d.late.length ? 'requieren atención' : 'todo al día', d.late.length ? 'bad' : 'ok')}${exKpi(d.week.length, 'Vencen en 7 días', 'próxima semana')}</div></div>
    <div class="exfilters noprint">${filtros}</div>
    <div class="exgrid">
      ${typeof expDashCard === 'function' && c.fase === '' && !c.dir && c.urg === '' ? expDashCard() : ''}
      ${exCard('Pipeline de fases', 'nº de listas por fase', pipeline, 'span2')}
      ${exCard('Avance por dirección', '% de tareas hechas', porDir)}
      ${exCard('Urgencia de las listas', 'nº de listas', urg)}
      ${exCard('Próximos vencimientos', '14 días', venc, 'span2')}
      ${cardFase}
      ${c.fase === '' ? exCard('Requiere atención', 'más urgentes y más tiempo sin avanzar', tabla, 'span3') : ''}
      ${cloud.on ? exCard('Carga por persona', 'tareas pendientes', carga) : ''}
    </div></div>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act="exf"],[data-act="exOpen"],[data-act="exPrint"],[data-act="exMail"]'); if (!b) return;
  if (b.dataset.act === 'exf') { const c = exCfg(); c[b.dataset.k] = c[b.dataset.k] === b.dataset.v ? '' : b.dataset.v; renderMain(); }
  else if (b.dataset.act === 'exOpen') { ui.view = 'list:' + b.dataset.l; ui.sel = null; render(); }
  else if (b.dataset.act === 'exMail') exMail();
  else window.print();
});
document.addEventListener('toggle', e => { const d = e.target; if (d.classList && d.classList.contains('exfd')) exCfg().open[d.dataset.i] = d.open; }, true);
function exMail() {
  const d = exData(), t0 = today(), pub = d.su.filter(x => x.f.fase === FASES.length - 1).length, av = exPct(d.suDone, d.suTot);
  const fases = FASES.map((f, i) => ({ f, n: d.su.filter(x => x.f.fase === i).length })).filter(x => x.n).map(x => `  · ${x.f[0]}: ${x.n}`).join('\n');
  const lt = d.late.slice(0, 15).map(t => `  · ${t.title} (${L(t.listId)?.name || ''}) — vencía ${fmtDate(t.due)}`).join('\n');
  const aten = d.su.filter(x => x.f.next && x.f.last).map(x => ({ n: x.l.name, d: dayDiff(t0, ymd(new Date(x.f.last))) })).sort((a, b) => b.d - a.d).slice(0, 8).map(x => `  · ${x.n}: ${x.d} días sin avance`).join('\n');
  const body = `Resumen semanal — supletorias (${parseD(t0).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })})\n\nListas de suples: ${d.su.length} (${pub} con resolución definitiva publicada)\nAvance global: ${av}% (${d.suDone} de ${d.suTot} pasos)\nTareas pendientes: ${d.pend.length} (${d.wait.length} en espera)\nAtrasadas: ${d.late.length}\nVencen en 7 días: ${d.week.length}\n\nListas por fase:\n${fases || '  —'}\n\n${d.late.length ? 'Atrasadas:\n' + lt + '\n\n' : ''}Listas con más tiempo sin avance:\n${aten || '  —'}\n`;
  sendMail(cloud.me || '', 'Resumen semanal de supletorias', body);
}
