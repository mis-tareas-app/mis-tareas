/* Capa de nube (Supabase): cuentas, sincronización, listas compartidas, avisos.
   Si config.js está vacío, window.cloud.on = false y la app funciona en local. */
(function () {
  'use strict';
  const C = window.TODO_CONFIG || {};
  const hasLib = !!(window.supabase || window.__sbMock);
  const cloud = window.cloud = { on: !!(C.supabaseUrl && C.supabaseKey && hasLib), me: '', meId: '', status: '', unread: 0, notifs: [] };
  if (!cloud.on) return;
  document.documentElement.classList.add('needauth');
  const sb = cloud.sb = window.__sbMock || window.supabase.createClient(C.supabaseUrl, C.supabaseKey);
  const PERSONAL = ['important', 'myDay', 'reminder', 'reminded', 'gcalId', 'iosSent'];
  const STATE_SET = ['theme', 'accent', 'clientId', 'calId', 'autoSync', 'sort', 'tagColors', 'dash', 'gcals', 'groups', 'listGroup', 'appBg', 'equipo', 'style'];
  const canon = v => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a < b ? -1 : 1)) : x);
  const pretty = e => (e || '').split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  const emptySnap = () => ({ lists: {}, members: {}, tasks: {}, state: '' });
  let snap = emptySnap(), started = false, starting = false, pushing = false, again = false, timer = null, retry = null, pullT = null;

  const listData = l => ({ name: l.name, emoji: l.emoji || '', color: l.color, bg: l.bg || 'none', inbox: !!l.inbox, ...(Number.isInteger(l.phase) ? { phase: l.phase } : {}), ...(l.dir ? { dir: l.dir } : {}), ...(l.prio ? { prio: l.prio } : {}), ...(l.urg ? { urg: l.urg } : {}), ...(l.gp ? { gp: l.gp } : {}) });
  const memberEmails = l => (l.members || []).filter(m => m.role !== 'owner').map(m => m.email).sort();
  const sharedTask = t => { const d = { ...t }; PERSONAL.concat(['id', 'listId']).forEach(k => delete d[k]); return d; };
  const personal = t => { const p = {}; PERSONAL.forEach(k => { if (t[k]) p[k] = t[k]; }); return p; };
  const taskJson = t => canon([t.listId, sharedTask(t)]);
  // Hash corto (cyrb53) para detectar cambios sin guardar el JSON completo de cada tarea en localStorage.
  const hsh = s => { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36); };
  const tsnap = t => { const j = taskJson(t); return { h: hsh(j), j, list: t.listId }; };
  const tdiff = t => snap.tasks[t.id]?.h !== hsh(taskJson(t));
  const stateObj = () => ({
    prefs: Object.fromEntries(S.tasks.map(t => [t.id, personal(t)]).filter(([, p]) => Object.keys(p).length)),
    templates: S.templates, settings: Object.fromEntries(STATE_SET.map(k => [k, S.settings[k]])),
  });
  const blank = () => ({ lists: [], tasks: [], templates: [], settings: fresh().settings });
  /* Copia local en IndexedDB (sin el límite de ~5 MB de localStorage). Escritura inmediata y agrupada; si IndexedDB no está, cae a localStorage. */
  const IDB = (() => {
    let dbp;
    const open = () => dbp ||= new Promise((res, rej) => { const r = indexedDB.open('mis-tareas', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const tx = (mode, fn) => open().then(db => new Promise((res, rej) => { const t = db.transaction('kv', mode), q = fn(t.objectStore('kv')); t.oncomplete = () => res(q && q.result); t.onerror = t.onabort = () => rej(t.error); }));
    return { get: k => tx('readonly', s => s.get(k)), set: (k, v) => tx('readwrite', s => s.put(v, k)), del: k => tx('readwrite', s => s.delete(k)) };
  })();
  const snapLite = () => ({ ...snap, tasks: Object.fromEntries(Object.entries(snap.tasks).map(([id, x]) => [id, { h: x.h, list: x.list, u: x.u }])) });
  let idbOk = false, wrBusy = null, dirtyS = false, dirtySnap = false;
  const writeLocal = (withSnap) => {
    if (!idbOk) {
      try { localStorage.setItem(KEY, JSON.stringify(S)); if (withSnap) localStorage.setItem(KEY + '.snap', JSON.stringify(snapLite())); }
      catch (e) { console.warn('persistLocal', e); cloud.lastErr = 'Almacenamiento local lleno: ' + (e && e.message || e); }
      return Promise.resolve();
    }
    dirtyS = true; if (withSnap) dirtySnap = true;
    if (wrBusy) return wrBusy;
    return wrBusy = (async () => {
      while (dirtyS || dirtySnap) {
        const ws = dirtyS, wn = dirtySnap; dirtyS = dirtySnap = false;
        try { if (ws) await IDB.set(KEY, JSON.stringify(S)); if (wn) await IDB.set(KEY + '.snap', JSON.stringify(snapLite())); }
        catch (e) { console.warn('idb', e); cloud.lastErr = 'Almacenamiento local: ' + (e && e.message || e); idbOk = false; let ok = false; try { localStorage.setItem(KEY, JSON.stringify(S)); localStorage.setItem(KEY + '.snap', JSON.stringify(snapLite())); ok = true; } catch { /* sin espacio */ } if (ok) { IDB.del(KEY).catch(() => { }); IDB.del(KEY + '.snap').catch(() => { }); } }
      }
      wrBusy = null;
    })();
  };
  const persistLocal = () => writeLocal(true);
  cloud.writeS = () => writeLocal(false);
  function setStatus(s) { cloud.status = s; if (typeof renderSide === 'function') renderSide(); }
  function refresh() {
    const ai = $('#addIn'), v = ai?.value, had = document.activeElement === ai, inDet = document.activeElement?.closest?.('#detail');
    renderSide(); renderMain(); if (!inDet) renderDetail();
    if (v) { const n = $('#addIn'); if (n) { n.value = v; if (had) n.focus(); } }
  }
  // o.keepTasks: descarga parcial (las marcas de las tareas sin cambios no se tocan). o.us: updated_at (ms) por tarea. o.full: momento de la última descarga completa.
  function rebuildSnap(o = {}) {
    const prev = snap; snap = emptySnap(); snap.full = o.full ?? prev.full;
    S.lists.forEach(l => { snap.lists[l.id] = { j: canon(listData(l)), owner: l.owner }; snap.members[l.id] = memberEmails(l); });
    if (o.keepTasks) snap.tasks = prev.tasks; else S.tasks.forEach(t => { snap.tasks[t.id] = { ...tsnap(t), u: o.us?.[t.id] }; });
    snap.state = canon(stateObj());
  }
  function pending() {
    const ids = new Set(S.tasks.map(t => t.id));
    return S.tasks.some(tdiff) || Object.keys(snap.tasks).some(id => !ids.has(id)) ||
      S.lists.some(l => snap.lists[l.id]?.j !== canon(listData(l)) || canon(snap.members[l.id] || []) !== canon(memberEmails(l))) ||
      Object.keys(snap.lists).some(id => !S.lists.some(l => l.id === id)) || (!!snap.state && snap.state !== canon(stateObj()));
  }

  /* ---------- subida ---------- */
  async function push() {
    if (!started) return;
    if (pushing) { again = true; return; }
    pushing = true; clearTimeout(timer); timer = null; clearTimeout(retry);
    try {
      S.lists.forEach(l => { if (!l.owner) Object.assign(l, { owner: cloud.meId, ownerEmail: cloud.me, members: l.members?.length ? l.members : [{ email: cloud.me, role: 'owner' }] }); });
      const mine = S.lists.filter(l => l.owner === cloud.meId);
      const lrows = mine.filter(l => snap.lists[l.id]?.j !== canon(listData(l))).map(l => ({ id: l.id, owner: cloud.meId, owner_email: cloud.me, data: { ...listData(l), v: 2 } }));
      if (lrows.length) { const { error } = await sb.from('lists').upsert(lrows); if (error) throw error; lrows.forEach(r => { const { v, ...d } = r.data; snap.lists[r.id] = { j: canon(d), owner: cloud.meId }; }); }
      for (const l of mine) {
        const want = memberEmails(l), have = snap.members[l.id] || [], add = want.filter(e => !have.includes(e)), del = have.filter(e => !want.includes(e));
        if (add.length) { const { error } = await sb.from('list_members').upsert(add.map(email => ({ list_id: l.id, email, role: 'member' }))); if (error) throw error; }
        if (del.length) { const { error } = await sb.from('list_members').delete().eq('list_id', l.id).in('email', del); if (error) throw error; }
        snap.members[l.id] = want;
      }
      const ch = S.tasks.filter(tdiff);
      const notes = ch.map(t => changeNote(t, snap.tasks[t.id])).filter(Boolean);
      for (let i = 0; i < ch.length; i += 100) {
        const part = ch.slice(i, i + 100);
        const ua = new Date().toISOString();
        const { error } = await sb.from('tasks').upsert(part.map(t => ({ id: t.id, list_id: t.listId, data: sharedTask(t), updated_at: ua })));
        if (error) throw error; part.forEach(t => { snap.tasks[t.id] = { ...tsnap(t), u: Date.parse(ua) }; });
      }
      const ids = new Set(S.tasks.map(t => t.id)), gone = Object.keys(snap.tasks).filter(id => !ids.has(id)), del = gone.filter(id => S.lists.some(l => l.id === snap.tasks[id].list));
      del.forEach(id => { const x = snap.tasks[id], o = x.j ? JSON.parse(x.j) : null; notes.push({ t: { id, listId: o ? o[0] : x.list }, text: o ? `borró: ${o[1].title}` : 'borró una tarea', type: 'del' }); });
      if (del.length) { const { error } = await sb.from('tasks').delete().in('id', del); if (error) throw error; }
      sendChanges(notes);
      gone.forEach(id => delete snap.tasks[id]);
      for (const id of Object.keys(snap.lists).filter(id => !S.lists.some(l => l.id === id))) {
        const q = snap.lists[id].owner === cloud.meId ? sb.from('lists').delete().eq('id', id) : sb.from('list_members').delete().eq('list_id', id).eq('email', cloud.me);
        const { error } = await q; if (error) throw error; delete snap.lists[id]; delete snap.members[id];
      }
      const st = canon(stateObj());
      if (snap.state && st !== snap.state) { const { error } = await sb.from('user_state').upsert({ user_id: cloud.meId, data: stateObj(), updated_at: new Date().toISOString() }); if (error) throw error; snap.state = st; }
      persistLocal(); cloud.lastOk = Date.now(); cloud.lastErr = ''; setStatus('Sincronizado');
    } catch (e) { console.warn('push', e); cloud.lastErr = (e && (e.message || e.code)) || String(e); setStatus((navigator.onLine === false ? 'Sin conexión' : 'Error al sincronizar') + ' · se reintentará'); retry = setTimeout(push, 15000); }
    finally { pushing = false; if (again) { again = false; schedulePush(); } }
  }
  const schedulePush = () => { if (!started) return; clearTimeout(timer); timer = setTimeout(push, 700); };
  cloud.onSave = schedulePush;
  cloud.pending = () => S.tasks.filter(tdiff).length + Object.keys(snap.tasks).filter(id => !S.tasks.some(t => t.id === id)).length;
  cloud.retryNow = async () => { clearTimeout(retry); clearTimeout(timer); setStatus('Sincronizando…'); try { await push(); await pull(); if (/^Sincroniz/.test(cloud.status) || cloud.status === 'Sincronizando…') setStatus('Sincronizado'); } catch (e) { cloud.lastErr = (e && (e.message || e.code)) || String(e); setStatus('Error al sincronizar'); } render(); };

  /* ---------- bajada ---------- */
  async function fetchAll(table, cols = '*') {
    let out = [], from = 0;
    for (;;) { const { data, error } = await sb.from(table).select(cols).range(from, from + 999); if (error) throw error; out = out.concat(data); if (data.length < 1000) break; from += 1000; }
    return out;
  }
  // Páginas en paralelo (el servidor devuelve como mucho 1000 filas por petición); si algo no cuadra, vuelve al método secuencial.
  async function fetchPaged(table, cols, order) {
    const q = (a, b, cnt) => { let x = sb.from(table).select(cols, cnt ? { count: 'exact' } : undefined); if (order) x = x.order(order); return x.range(a, b); };
    const first = await q(0, 999, true); if (first.error) throw first.error;
    let out = first.data; if (out.length < 1000) return out;
    const n = first.count; if (n == null || n < out.length) return fetchAll(table, cols);
    const pages = []; for (let f = 1000; f < n; f += 1000) pages.push(q(f, f + 999));
    for (const r of await Promise.all(pages)) { if (r.error) throw r.error; out = out.concat(r.data); }
    if (out.length !== n || (order && new Set(out.map(r => r[order])).size !== out.length)) return fetchAll(table, cols);
    return out;
  }
  const FULL_EVERY = 6 * 3600e3; // descarga completa de respaldo cada 6 h (por si alguna fila cambió sin tocar updated_at)
  async function pull(forceFull) {
    const delta = !forceFull && snap.full && Date.now() - snap.full < FULL_EVERY && S.tasks.length > 0;
    const [Ls, Ms, Ts, U] = await Promise.all([fetchAll('lists'), fetchAll('list_members'), delta ? fetchPaged('tasks', 'id,updated_at', 'id') : fetchPaged('tasks', '*', 'id'), sb.from('user_state').select('data').eq('user_id', cloud.meId).maybeSingle()]);
    if (U.error) throw U.error;
    const st = U.data?.data || {}, prefs = st.prefs || {};
    let us = null, rows = null;
    if (delta) {
      const changed = Ts.filter(r => snap.tasks[r.id]?.u !== Date.parse(r.updated_at)).map(r => r.id), chunks = [];
      for (let i = 0; i < changed.length; i += 40) chunks.push(changed.slice(i, i + 40));
      const rs = await Promise.all(chunks.map(c => sb.from('tasks').select('*').in('id', c)));
      rs.forEach(r => { if (r.error) throw r.error; });
      rows = new Map(rs.flatMap(r => r.data).map(r => [r.id, r]));
    }
    Ls.sort((a, b) => (b.data.inbox ? 1 : 0) - (a.data.inbox ? 1 : 0) || (a.created_at || '').localeCompare(b.created_at || ''));
    S.lists = Ls.map(r => ({ ...r.data, id: r.id, owner: r.owner, ownerEmail: r.owner_email, members: [{ email: r.owner_email, role: 'owner' }, ...Ms.filter(m => m.list_id === r.id).map(m => ({ email: m.email, role: 'member' }))] }));
    if (delta) {
      const local = new Map(S.tasks.map(t => [t.id, t])), out = [], ids = new Set();
      for (const r of Ts) {
        const row = rows.get(r.id), t = local.get(r.id); if (!row && !t) continue;
        const base = row ? { ...row.data, id: row.id, listId: row.list_id } : { ...sharedTask(t), id: t.id, listId: t.listId };
        out.push(normTask({ ...base, ...(prefs[r.id] || {}) })); ids.add(r.id);
        if (row) snap.tasks[r.id] = { ...tsnap(out[out.length - 1]), u: Date.parse(row.updated_at) };
      }
      Object.keys(snap.tasks).forEach(id => { if (!ids.has(id)) delete snap.tasks[id]; });
      S.tasks = out;
    } else {
      S.tasks = Ts.map(r => normTask({ ...r.data, id: r.id, listId: r.list_id, ...(prefs[r.id] || {}) }));
      us = Object.fromEntries(Ts.map(r => [r.id, Date.parse(r.updated_at)]));
    }
    if (st.templates) S.templates = st.templates;
    if (st.settings) Object.keys(st.settings).forEach(k => { if (st.settings[k] !== undefined && st.settings[k] !== null) S.settings[k] = st.settings[k]; });
    if (delta) rebuildSnap({ keepTasks: true }); else rebuildSnap({ us, full: Date.now() });
    persistLocal(); cloud.lastPull = { delta: !!delta, tareas: Ts.length, bajadas: delta ? rows.size : Ts.length, at: Date.now() };
  }
  function pullSoon() {
    clearTimeout(pullT);
    pullT = setTimeout(async () => {
      if (pushing || timer || pending()) return pullSoon();
      try { await pull(); refresh(); } catch (e) { console.warn('pull', e); }
    }, 900);
  }

  /* ---------- primer uso e importación ---------- */
  async function firstRun() {
    let old = null; try { old = JSON.parse(localStorage.getItem('todo.v1')); } catch { /* sin datos */ }
    const has = old && !localStorage.getItem('todo.v1.migrated') && ((old.tasks || []).length || (old.lists || []).length > 1);
    if (has && confirm('Hay datos guardados en este navegador. ¿Subirlos a tu cuenta?')) { await importLocal(old); localStorage.setItem('todo.v1.migrated', '1'); }
    else S.lists.push(newList({ name: 'Tareas', emoji: '🏠', inbox: true }));
    save(); await push();
  }
  const newList = o => ({ id: uid(), color: COLORS[0], bg: 'none', ...o, owner: cloud.meId, ownerEmail: cloud.me, members: [{ email: cloud.me, role: 'owner' }] });
  async function importLocal(d) {
    const map = {};
    (d.lists || []).forEach(l => { const nl = newList({ name: l.name, emoji: l.emoji, color: l.color, bg: l.bg, inbox: !!l.inbox || l.id === 'inbox' }); map[l.id] = nl.id; S.lists.push(nl); });
    if (!S.lists.length) S.lists.push(newList({ name: 'Tareas', emoji: '🏠', inbox: true }));
    if (!S.lists.some(l => l.inbox)) S.lists[0].inbox = true;
    for (const t of d.tasks || []) {
      const nt = normTask({ ...t, id: uid(), listId: map[t.listId] || inboxId(), createdBy: cloud.me, attachments: [] });
      for (const a of t.attachments || []) { try { const blob = await fileGet(a.id); if (blob) nt.attachments.push({ ...a, path: await cloud.upload(nt, a.id, blob) }); } catch (e) { console.warn('adjunto', e); } }
      S.tasks.push(nt);
    }
    S.templates = d.templates || []; if (d.settings) STATE_SET.forEach(k => { if (d.settings[k] !== undefined) S.settings[k] = d.settings[k]; });
  }

  /* ---------- tiempo real ---------- */
  function onTask(p) {
    if (p.eventType === 'DELETE') {
      const id = p.old.id, i = S.tasks.findIndex(t => t.id === id);
      if (i >= 0) { S.tasks.splice(i, 1); if (ui.sel === id) ui.sel = null; } delete snap.tasks[id]; persistLocal(); refresh(); return;
    }
    const r = p.new, old = S.tasks.find(t => t.id === r.id), nt = normTask({ ...r.data, id: r.id, listId: r.list_id });
    if (!S.lists.some(l => l.id === r.list_id)) return pullSoon();
    if (old) PERSONAL.forEach(k => { if (old[k] !== undefined) nt[k] = old[k]; });
    if (old && taskJson(old) === taskJson(nt)) return;
    if (old) S.tasks[S.tasks.indexOf(old)] = nt; else S.tasks.push(nt);
    snap.tasks[nt.id] = { ...tsnap(nt), u: r.updated_at ? Date.parse(r.updated_at) : undefined }; persistLocal(); refresh();
    if (S.settings.gConnected && typeof queueSync === 'function') queueSync(nt.id);
  }
  function onList(p) {
    if (p.eventType === 'DELETE') {
      const id = p.old.id; S.lists = S.lists.filter(l => l.id !== id); S.tasks = S.tasks.filter(t => t.listId !== id);
      delete snap.lists[id]; if (ui.view === 'list:' + id) ui.view = 'myday'; persistLocal(); refresh(); return;
    }
    pullSoon();
  }
  function onNotif(p) {
    const n = p.new; if ((n.to_email || '').toLowerCase() !== cloud.me) return;
    cloud.notifs.unshift(n); cloud.unread++; renderSide(); toast('🔔 ' + n.text);
    if ('Notification' in window && Notification.permission === 'granted') new Notification('Mis Tareas', { body: n.text, icon: 'icon-192.png', tag: n.id });
  }
  function subscribe() {
    sb.channel('db')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, onTask)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'lists' }, onList)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'list_members' }, pullSoon)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, onNotif)
      .subscribe();
    document.addEventListener('visibilitychange', () => { if (!document.hidden) pullSoon(); });
    window.addEventListener('online', () => { push(); pullSoon(); });
  }

  /* ---------- avisos ---------- */
  async function loadNotifs() {
    const { data, error } = await sb.from('notifications').select('*').order('created_at', { ascending: false }).limit(50);
    if (error) return console.warn('notifs', error);
    cloud.notifs = data || []; cloud.unread = cloud.notifs.filter(n => !n.read).length; renderSide();
  }
  cloud.markRead = async () => {
    const ids = cloud.notifs.filter(n => !n.read).map(n => n.id); if (!ids.length) return;
    cloud.notifs.forEach(n => { n.read = true; }); cloud.unread = 0; renderSide();
    const { error } = await sb.from('notifications').update({ read: true }).in('id', ids); if (error) console.warn(error);
  };
  cloud.markOne = async id => {
    const n = cloud.notifs.find(x => String(x.id) === String(id)); if (!n || n.read) return;
    n.read = true; cloud.unread = cloud.notifs.filter(x => !x.read).length; renderSide();
    const { error } = await sb.from('notifications').update({ read: true }).eq('id', n.id); if (error) console.warn(error);
  };
  /* Aviso a las demás personas de la lista de cualquier cambio que hago en una tarea compartida.
     Como mucho un aviso por tarea cada 2 minutos, para no llenar la campana mientras se escribe. */
  const lastNote = {};
  function changeNote(t, old) {
    const l = L(t.listId); if (!l || (l.members || []).length < 2) return null;
    if (Date.now() - (lastNote[t.id] || 0) < 120000) return null;
    let text;
    if (!old) { if (t.createdBy !== cloud.me || Date.now() - t.created > 600000) return null; text = `creó: ${t.title}`; }
    else {
      if (!old.j) { lastNote[t.id] = Date.now(); return { t, text: `editó: ${t.title}`, type: 'change' }; }
      const [ol, o] = JSON.parse(old.j), w = [];
      if (o.done && !t.done) w.push('la reabrió');
      if ((o.wait || '') !== t.wait) w.push(t.wait ? `la dejó en espera de ${t.wait}` : 'la sacó de espera');
      if (o.title !== t.title) w.push('cambió el título');
      if (ol !== t.listId) w.push(`la movió a ${l.name}`);
      if (o.start !== t.start || o.due !== t.due || o.time !== t.time) w.push('cambió las fechas');
      const sd = x => (x.steps || []).filter(s => s.done).length;
      if (sd(o) !== sd(t) || (o.pct || 0) !== (t.pct || 0) || canon(o.assignees) !== canon(t.assignees)) w.push(`avanzó (${prog(t).pct}%)`);
      if ((o.steps || []).length !== t.steps.length) w.push('cambió los pasos');
      if (o.note !== t.note) w.push('editó las notas');
      if ((o.attachments || []).length !== t.attachments.length) w.push('cambió los adjuntos');
      if (!w.length) return null;
      text = `${w.join(', ')}: ${t.title}`;
    }
    lastNote[t.id] = Date.now();
    return { t, text, type: 'change' };
  }
  async function sendChanges(notes) {
    const rows = [];
    notes.forEach(n => (L(n.t.listId)?.members || []).map(m => m.email.toLowerCase()).filter(e => e !== cloud.me)
      .forEach(e => rows.push({ to_email: e, from_email: cloud.me, type: n.type, task_id: n.type === 'del' ? null : n.t.id, text: `${pretty(cloud.me)} ${n.text}` })));
    if (!rows.length) return;
    const { error } = await sb.from('notifications').insert(rows); if (error) console.warn('avisos', error);
  }
  cloud.notify = async (type, t, extra) => {
    const me = cloud.me, l = L(t.listId), members = (l?.members || []).map(m => m.email);
    let to, text;
    if (type === 'assign') { to = extra; text = `${pretty(me)} te asignó: ${t.title}`; }
    else if (type === 'done') { to = [t.createdBy, t.coordinator, l?.ownerEmail, ...t.assignees.map(a => a.email)]; text = `${pretty(me)} completó: ${t.title}`; }
    else { to = [t.coordinator, t.createdBy]; text = `${pretty(me)} terminó su parte de: ${t.title}`; }
    to = [...new Set(to.filter(Boolean).map(e => e.toLowerCase()))].filter(e => e !== me && members.includes(e));
    if (!to.length) return;
    const { error } = await sb.from('notifications').insert(to.map(e => ({ to_email: e, from_email: me, type, task_id: t.id, text })));
    if (error) console.warn('notify', error);
  };

  /* ---------- archivos ---------- */
  cloud.upload = async (t, id, blob) => {
    const path = `${t.listId}/${t.id}/${id}`;
    const { error } = await sb.storage.from('attachments').upload(path, blob, { upsert: true, contentType: blob.type || 'application/octet-stream' });
    if (error) throw error; return path;
  };
  cloud.download = async a => { const { data, error } = await sb.storage.from('attachments').download(a.path); if (error) throw error; return data; };
  cloud.remove = (t, a) => a.path ? sb.storage.from('attachments').remove([a.path]) : null;

  /* ---------- sesión ---------- */
  cloud.logout = async () => { await sb.auth.signOut(); location.reload(); };
  async function start(session) {
    if (started || starting) return; starting = true;
    cloud.me = session.user.email.toLowerCase(); cloud.meId = session.user.id; KEY = 'todo.cloud.' + cloud.meId;
    let rawS = null, rawSnap = null, fromLS = false;
    try { rawS = await IDB.get(KEY); rawSnap = await IDB.get(KEY + '.snap'); idbOk = true; navigator.storage?.persist?.(); } catch (e) { console.warn('idb no disponible', e); idbOk = false; }
    if (rawS == null) { rawS = localStorage.getItem(KEY); if (rawSnap == null) rawSnap = localStorage.getItem(KEY + '.snap'); fromLS = rawS != null; }
    try { S = JSON.parse(rawS) || blank(); } catch { S = blank(); }
    S.settings = Object.assign(fresh().settings, S.settings); S.templates ||= []; (S.tasks ||= []).forEach(normTask); S.lists ||= [];
    try { snap = JSON.parse(rawSnap) || emptySnap(); } catch { snap = emptySnap(); }
    Object.values(snap.tasks || {}).forEach(x => { if (x.j && !x.h) { x.h = hsh(x.j); delete x.j; } });
    started = true; document.documentElement.classList.remove('needauth'); setStatus('Sincronizando…'); render();
    // Protección: si los datos locales parecen viejos (sin copia de referencia, o con muchísimas diferencias), NO se suben: se bajan los de la nube.
    const nT = S.tasks.length, difT = S.tasks.filter(tdiff).length, stale = !Object.keys(snap.tasks).length && !Object.keys(snap.lists).length || (nT > 50 && difT > 100 && difT > nT * .2);
    if (stale && nT) console.warn('Datos locales antiguos: no se suben, se bajan los de la nube', { nT, difT });
    try { if (!stale) await push(); await pull(); if (!S.lists.length) await firstRun(); setStatus('Sincronizado'); }
    catch (e) { console.warn('start', e); cloud.lastErr = (e && (e.message || e.code)) || String(e); setStatus(navigator.onLine === false ? 'Sin conexión' : 'Error al sincronizar'); setTimeout(async () => { try { await push(); await pull(); setStatus('Sincronizado'); render(); } catch (e2) { cloud.lastErr = (e2 && (e2.message || e2.code)) || String(e2); } }, 10000); }
    subscribe(); loadNotifs(); render();
    if (idbOk) {
      try {
        await persistLocal(); const chk = JSON.parse(await IDB.get(KEY) || 'null');
        if (chk && Array.isArray(chk.tasks) && chk.tasks.length === S.tasks.length && localStorage.getItem(KEY) != null) { localStorage.removeItem(KEY); localStorage.removeItem(KEY + '.snap'); console.info('Copia local migrada a IndexedDB' + (fromLS ? '' : ' (localStorage limpiado)')); }
      } catch (e) { console.warn('migración idb', e); }
    }
  }
  window.addEventListener('DOMContentLoaded', async () => {
    $('#authGoogle').onclick = () => sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
    $('#authMail').onclick = async () => {
      const email = $('#authEmail').value.trim(); if (!email) return;
      const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname } });
      $('#authMsg').textContent = error ? 'Error: ' + error.message : 'Revisa tu correo y abre el enlace.';
    };
    sb.auth.onAuthStateChange((ev, sess) => { if (sess && !started) start(sess); });
    const { data } = await sb.auth.getSession(); if (data?.session) start(data.session);
  });
  cloud._test = { push, pull, fetchPaged, pending, get snap() { return snap; }, start };
})();
