// Envía los avisos push pendientes (recordatorios vencidos y avisos de listas compartidas).
// Lo ejecuta GitHub Actions cada 5 minutos. Secretos: VAPID_PRIVATE, CLAVE.
import webpush from 'web-push';
const URL_ = 'https://ycoizrvtyuwrmjvpxnpz.supabase.co', KEY = 'sb_publishable_llaePA5bQNyhvA4JjsoX4Q_t2raXXUy';
const PUB = 'BJOj8foUg2_bRVJRWkz808Ydi-9RXRLen1IOkIunPKox15DqCE4lTcH2W2d842LiAM9kv10FHSBjPrb6Dva2rRY';
const { VAPID_PRIVATE, CLAVE } = process.env;
if (!VAPID_PRIVATE || !CLAVE) throw new Error('faltan secretos');
webpush.setVapidDetails('https://mis-tareas-app.github.io/mis-tareas/', PUB, VAPID_PRIVATE);
const rpc = async (fn, body) => {
  const r = await fetch(`${URL_}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_clave: CLAVE, ...body }) });
  if (!r.ok) throw new Error(fn + ' ' + r.status + ' ' + (await r.text()).slice(0, 200));
  const t = await r.text(); return t ? JSON.parse(t) : null;
};
const d = await rpc('push_pendientes', {});
const porUser = {}, porMail = {};
d.subs.forEach(s => { (porUser[s.user_id] ||= []).push(s); (porMail[(s.email || '').toLowerCase()] ||= []).push(s); });
const jobs = [];
d.reminders.forEach(r => (porUser[r.user_id] || []).length && jobs.push({ k: r.k, subs: porUser[r.user_id], msg: { title: '⏰ Recordatorio', body: r.title || 'Tarea', tag: r.k } }));
d.notifs.forEach(n => (porMail[(n.email || '').toLowerCase()] || []).length && jobs.push({ k: n.k, subs: porMail[n.email.toLowerCase()], msg: { title: 'Mis Tareas', body: n.text, tag: n.k } }));
(d.stale || []).forEach(n => (porMail[(n.email || '').toLowerCase()] || []).length && jobs.push({ k: n.k, subs: porMail[n.email.toLowerCase()], msg: { title: '⚠️ Listas sin avance', body: n.text, tag: n.k } }));
(d.plazos || []).forEach(n => (porMail[(n.email || '').toLowerCase()] || []).length && jobs.push({ k: n.k, subs: porMail[n.email.toLowerCase()], msg: { title: '⚖️ Plazo de expediente', body: n.text, tag: n.k } }));
const hechos = new Set(), muertos = new Set();
for (const j of jobs) {
  for (const s of j.subs) {
    try { await webpush.sendNotification(s.sub, JSON.stringify(j.msg), { TTL: 86400 }); hechos.add(j.k); }
    catch (e) { if (e.statusCode === 404 || e.statusCode === 410) muertos.add(s.endpoint); else console.error('push', e.statusCode, e.body?.slice?.(0, 100)); }
  }
}
await rpc('push_marcar', { p_keys: [...hechos], p_borrar: [...muertos] });
console.log(`suscripciones ${d.subs.length}, avisos enviados ${hechos.size}, suscripciones caducadas ${muertos.size}`);
