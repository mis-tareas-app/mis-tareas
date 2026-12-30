/* Comentarios por tarea y chat por lista (tabla messages de Supabase, ver supabase/chat.sql) */
(() => {
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const msgs = {}, loaded = {}, draft = {}, errs = {};
  const key = (lid, tid) => tid || 'L' + lid;
  const pn = e => (e || '').split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  const when = ts => { const d = new Date(ts), h = d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }); return new Date().toDateString() === d.toDateString() ? h : d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }) + ' ' + h; };
  const lp = e => (e || '').split('@')[0].toLowerCase();
  const memb = lid => { const l = L(lid); return l ? [...new Set([...(l.members || []).map(m => m.email), l.ownerEmail].filter(Boolean).map(e => e.toLowerCase()))].filter(e => e !== cloud.me) : []; };
  const mentioned = (lid, body) => { const mm = memb(lid), out = new Set(); (body.match(/@[\w.\-]+/g) || []).forEach(tk => { const w = tk.slice(1).replace(/[.\-]+$/, '').toLowerCase(); const e = mm.find(x => lp(x) === w); if (e) out.add(e); }); return [...out]; };
  const hl = (lid, html) => { const mm = memb(lid).map(lp); return html.replace(/@([\w.\-]+)/g, (all, w) => { const c = w.replace(/[.\-]+$/, ''); return mm.includes(c.toLowerCase()) || c.toLowerCase() === lp(cloud.me) ? `<span class="mtn">@${c}</span>${w.slice(c.length)}` : all; }); };
  const counts = {};
  window.chatCount = id => counts[id] || 0;
  async function loadCounts() { if (!cloud.on || !cloud.sb) return; const { data } = await cloud.sb.from('messages').select('task_id').not('task_id', 'is', null).limit(5000); if (!data) return; Object.keys(counts).forEach(k => delete counts[k]); data.forEach(r => counts[r.task_id] = (counts[r.task_id] || 0) + 1); render(); }
  const ready = lid => cloud.on && cloud.me && UUID.test(lid || '');

  async function load(lid, tid) {
    const k = key(lid, tid); if (loaded[k]) return; loaded[k] = 'loading';
    let q = cloud.sb.from('messages').select('*').eq('list_id', lid).order('created_at', { ascending: true }).limit(300);
    q = tid ? q.eq('task_id', tid) : q.is('task_id', null);
    const { data, error } = await q;
    if (error) { delete loaded[k]; errs[k] = /messages/.test(error.message) ? 'El chat aún no está activado (falta ejecutar chat.sql en Supabase).' : error.message; }
    else { msgs[k] = data; loaded[k] = true; delete errs[k]; }
    paint(k);
  }
  function rows(k) {
    if (errs[k]) return `<div class="cempty">${esc(errs[k])}</div>`;
    if (loaded[k] !== true) return '<div class="cempty">Cargando…</div>';
    const a = msgs[k] || []; if (!a.length) return '<div class="cempty">Aún no hay mensajes.</div>';
    return a.map(m => { const me = (m.author || '').toLowerCase() === cloud.me; return `<div class="cm ${me ? 'me' : ''}" data-id="${m.id}">${avatar(m.author)}<div class="cb"><div class="cn"><b>${esc(me ? 'Yo' : nameOf(m.author))}</b> <span>${when(m.created_at)}</span>${me ? '<button class="x" data-act="chatDel" title="Borrar mensaje">✕</button>' : ''}</div><div class="ct">${hl(m.list_id, esc(m.body)).replace(/\n/g, '<br>')}</div></div></div>`; }).join('');
  }
  function paint(k) {
    document.querySelectorAll('.chat').forEach(c => { if (c.dataset.k !== k) return; const box = c.querySelector('.cmsgs'); if (!box) return; box.innerHTML = rows(k); box.scrollTop = box.scrollHeight; });
  }
  function box(lid, tid) {
    const k = key(lid, tid); load(lid, tid);
    return `<div class="chat" data-k="${k}" data-l="${lid}" data-t="${tid || ''}"><div class="cmsgs">${rows(k)}</div>
      <div class="cin"><textarea rows="1" placeholder="${tid ? 'Escribe un comentario… (@ para mencionar)' : 'Escribe un mensaje… (@ para mencionar)'}">${esc(draft[k] || '')}</textarea><button data-act="chatSend">Enviar</button></div></div>`;
  }
  window.chatTask = t => {
    if (!cloud.on || !L(t.listId) || !ready(t.listId)) return '';
    const h = box(t.listId, t.id); setTimeout(() => document.querySelectorAll('.chat .cmsgs').forEach(b => b.scrollTop = b.scrollHeight));
    return `<div class="dsec"><div class="drow"><span class="ic">💬</span><b>Comentarios</b></div>${h}</div>`;
  };
  window.renderChat = m => {
    const lid = ui.view.slice(5), l = L(lid);
    if (!l) { ui.view = 'myday'; return renderMain(); }
    m.innerHTML = `<div class="mhead"><button class="burger" data-act="burger">☰</button><h1>💬 ${esc((l.emoji || '') + ' ' + l.name)}</h1><div class="tools"><button data-act="chatBack" data-l="${lid}">← Volver a la lista</button></div></div>
      ${ready(lid) ? `<div class="chatbig">${box(lid, '')}</div>` : '<div class="cempty">El chat necesita sesión iniciada y que la lista esté en la nube.</div>'}`;
    const c = m.querySelector('.cmsgs'); if (c) setTimeout(() => c.scrollTop = c.scrollHeight);
  };

  async function send(c) {
    const ta = c.querySelector('textarea'), body = ta.value.trim(); if (!body) return;
    const lid = c.dataset.l, tid = c.dataset.t, k = c.dataset.k;
    ta.value = ''; draft[k] = '';
    const { data, error } = await cloud.sb.from('messages').insert({ list_id: lid, task_id: tid || null, body }).select().single();
    if (error) { toast('No se pudo enviar: ' + error.message); ta.value = body; draft[k] = body; return; }
    if (loaded[k] === true && !(msgs[k] || []).some(x => x.id === data.id)) (msgs[k] ||= []).push(data);
    if (tid) counts[tid] = (counts[tid] || 0) + 1;
    paint(k); notify(lid, tid, body); if (tid) render();
  }
  async function notify(lid, tid, body) {
    const l = L(lid), t = tid ? S.tasks.find(x => x.id === tid) : null; if (!l) return;
    const members = [...(l.members || []).map(m => m.email), l.ownerEmail].filter(Boolean).map(e => e.toLowerCase());
    let to = members;
    if (t) to = [t.coordinator, t.createdBy, ...t.assignees.map(a => a.email)].filter(Boolean).map(e => e.toLowerCase()).filter(e => members.includes(e));
    const mn = mentioned(lid, body); to = [...new Set(to)].filter(e => e !== cloud.me && !mn.includes(e)); if (!to.length && !mn.length) return;
    const cut = body.length > 80 ? body.slice(0, 80) + '…' : body, ty = t ? 'chat' : 'chatl', tk = tid || lid, nm = pn(cloud.me), tt = t ? t.title : l.name;
    const { error } = await cloud.sb.from('notifications').insert([
      ...to.map(e => ({ to_email: e, from_email: cloud.me, type: ty, task_id: tk, text: `${nm} ${t ? 'comentó en' : 'escribió en'} «${tt}»: ${cut}` })),
      ...mn.map(e => ({ to_email: e, from_email: cloud.me, type: ty, task_id: tk, text: `${nm} te mencionó en «${tt}»: ${cut}` }))]);
    if (error) console.warn('chat notify', error);
    else if (mn.length && typeof sendMail === 'function') sendMail(mn.join(','), `${nm} te mencionó en «${tt}»`, `Hola,\n\n${nm} te ha mencionado en «${tt}»${t ? ' (' + l.name + ')' : ''}:\n\n${body.length > 400 ? body.slice(0, 400) + '…' : body}\n\nÁbrelo en Mis Tareas: https://mis-tareas-app.github.io/mis-tareas/\n`);
  }

  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-act]'); if (!b) return; const a = b.dataset.act;
    if (a === 'chatSend') send(b.closest('.chat'));
    else if (a === 'chatDel') {
      const c = b.closest('.chat'), id = b.closest('.cm').dataset.id; if (!confirm('¿Borrar este mensaje?')) return;
      const { error } = await cloud.sb.from('messages').delete().eq('id', id); if (error) return toast('No se pudo borrar: ' + error.message);
      Object.keys(msgs).forEach(k => { msgs[k] = msgs[k].filter(x => x.id !== id); }); paint(c.dataset.k);
    }
    else if (a === 'chatOpen') { ui.view = 'chat:' + b.dataset.l; ui.sel = null; render(); }
    else if (a === 'chatBack') { ui.view = 'list:' + b.dataset.l; render(); }
  });
  document.addEventListener('input', e => { const ta = e.target.closest('.chat textarea'); if (!ta) return; draft[ta.closest('.chat').dataset.k] = ta.value; ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 140) + 'px'; });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && e.target.matches('.chat textarea')) { e.preventDefault(); send(e.target.closest('.chat')); } });

  /* Selector de @menciones */
  let pop = null;
  const closePop = () => { if (pop) { pop.el.remove(); pop = null; } };
  const popItems = (lid, q) => memb(lid).filter(e => !q || lp(e).includes(q) || nameOf(e).toLowerCase().includes(q)).slice(0, 6);
  function drawPop() {
    pop.el.innerHTML = pop.items.map((e, i) => `<div class="mpi ${i === pop.sel ? 'on' : ''}" data-e="${esc(e)}">${avatar(e)}<span>${esc(nameOf(e))}</span><small>@${esc(lp(e))}</small></div>`).join('');
  }
  function pick(e) {
    const ta = pop.ta, v = ta.value, end = ta.selectionStart, ins = '@' + lp(e) + ' ';
    ta.value = v.slice(0, pop.at) + ins + v.slice(end); const p = pop.at + ins.length; ta.setSelectionRange(p, p); ta.focus();
    ta.dispatchEvent(new Event('input', { bubbles: true })); closePop();
  }
  document.addEventListener('input', e => {
    const ta = e.target.closest('.chat textarea'); if (!ta) return;
    const m = /(^|\s)@([\w.\-]*)$/.exec(ta.value.slice(0, ta.selectionStart)); if (!m) return closePop();
    const c = ta.closest('.chat'), items = popItems(c.dataset.l, m[2].toLowerCase()); if (!items.length) return closePop();
    if (!pop) { const el = document.createElement('div'); el.className = 'mpop'; c.appendChild(el); pop = { el, ta, sel: 0 }; }
    pop.ta = ta; pop.items = items; pop.at = ta.selectionStart - m[2].length - 1; pop.sel = Math.min(pop.sel, items.length - 1); drawPop();
  });
  document.addEventListener('keydown', e => {
    if (!pop || !e.target.matches('.chat textarea')) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); pop.sel = (pop.sel + (e.key === 'ArrowDown' ? 1 : -1) + pop.items.length) % pop.items.length; drawPop(); }
    else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); pick(pop.items[pop.sel]); }
    else if (e.key === 'Escape') { e.stopPropagation(); closePop(); }
  }, true);
  document.addEventListener('mousedown', e => { const i = e.target.closest('.mpi'); if (i && pop) { e.preventDefault(); pick(i.dataset.e); } else if (!e.target.closest('.mpop')) closePop(); });

  const tm = setInterval(() => {
    if (!cloud.me || !cloud.sb?.channel) return; clearInterval(tm);
    loadCounts();
    cloud.sb.channel('chat')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, p => {
        const m = p.new, k = key(m.list_id, m.task_id); if (m.task_id && (m.author || '').toLowerCase() !== cloud.me) { counts[m.task_id] = (counts[m.task_id] || 0) + 1; render(); }
        if (loaded[k] === true && !(msgs[k] || []).some(x => x.id === m.id)) { (msgs[k] ||= []).push(m); paint(k); }
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'messages' }, p => {
        const id = p.old.id; Object.keys(msgs).forEach(k => { if (msgs[k].some(x => x.id === id)) { msgs[k] = msgs[k].filter(x => x.id !== id); paint(k); } });
      }).subscribe();
  }, 1500);
})();
