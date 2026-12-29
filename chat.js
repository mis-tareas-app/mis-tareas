/* Comentarios por tarea y chat por lista (tabla messages de Supabase, ver supabase/chat.sql) */
(() => {
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const msgs = {}, loaded = {}, draft = {}, errs = {};
  const key = (lid, tid) => tid || 'L' + lid;
  const pn = e => (e || '').split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  const when = ts => { const d = new Date(ts), h = d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }); return new Date().toDateString() === d.toDateString() ? h : d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }) + ' ' + h; };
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
    return a.map(m => { const me = (m.author || '').toLowerCase() === cloud.me; return `<div class="cm ${me ? 'me' : ''}" data-id="${m.id}">${avatar(m.author)}<div class="cb"><div class="cn"><b>${esc(me ? 'Yo' : nameOf(m.author))}</b> <span>${when(m.created_at)}</span>${me ? '<button class="x" data-act="chatDel" title="Borrar mensaje">✕</button>' : ''}</div><div class="ct">${esc(m.body).replace(/\n/g, '<br>')}</div></div></div>`; }).join('');
  }
  function paint(k) {
    document.querySelectorAll('.chat').forEach(c => { if (c.dataset.k !== k) return; const box = c.querySelector('.cmsgs'); if (!box) return; box.innerHTML = rows(k); box.scrollTop = box.scrollHeight; });
  }
  function box(lid, tid) {
    const k = key(lid, tid); load(lid, tid);
    return `<div class="chat" data-k="${k}" data-l="${lid}" data-t="${tid || ''}"><div class="cmsgs">${rows(k)}</div>
      <div class="cin"><textarea rows="1" placeholder="${tid ? 'Escribe un comentario…' : 'Escribe un mensaje…'}">${esc(draft[k] || '')}</textarea><button data-act="chatSend">Enviar</button></div></div>`;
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
    paint(k); notify(lid, tid, body);
  }
  async function notify(lid, tid, body) {
    const l = L(lid), t = tid ? S.tasks.find(x => x.id === tid) : null; if (!l) return;
    const members = [...(l.members || []).map(m => m.email), l.ownerEmail].filter(Boolean).map(e => e.toLowerCase());
    let to = members;
    if (t) to = [t.coordinator, t.createdBy, ...t.assignees.map(a => a.email)].filter(Boolean).map(e => e.toLowerCase()).filter(e => members.includes(e));
    to = [...new Set(to)].filter(e => e !== cloud.me); if (!to.length) return;
    const txt = `${pn(cloud.me)} ${t ? 'comentó en' : 'escribió en'} «${t ? t.title : l.name}»: ${body.length > 80 ? body.slice(0, 80) + '…' : body}`;
    const { error } = await cloud.sb.from('notifications').insert(to.map(e => ({ to_email: e, from_email: cloud.me, type: t ? 'chat' : 'chatl', task_id: tid || lid, text: txt })));
    if (error) console.warn('chat notify', error);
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

  const tm = setInterval(() => {
    if (!cloud.me || !cloud.sb?.channel) return; clearInterval(tm);
    cloud.sb.channel('chat')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, p => {
        const m = p.new, k = key(m.list_id, m.task_id);
        if (loaded[k] === true && !(msgs[k] || []).some(x => x.id === m.id)) { (msgs[k] ||= []).push(m); paint(k); }
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'messages' }, p => {
        const id = p.old.id; Object.keys(msgs).forEach(k => { if (msgs[k].some(x => x.id === id)) { msgs[k] = msgs[k].filter(x => x.id !== id); paint(k); } });
      }).subscribe();
  }, 1500);
})();
