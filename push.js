/* Avisos push (Web Push): suscribe este dispositivo y guarda la suscripción en Supabase. */
(() => {
  const st = t => { const e = document.getElementById('pushSt'); if (e) e.textContent = t; };
  const b64 = s => { const p = '='.repeat((4 - s.length % 4) % 4), r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(r, c => c.charCodeAt(0)); };
  const ok = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  async function reg() { return (await navigator.serviceWorker.getRegistration()) || navigator.serviceWorker.ready; }
  async function refresh() {
    if (!ok()) return st(/iPhone|iPad/.test(navigator.userAgent) ? 'En iPhone hay que abrir la app desde el icono de la pantalla de inicio.' : 'Este navegador no admite avisos.');
    const s = await (await reg()).pushManager.getSubscription();
    st(s ? '✔ Activados en este dispositivo' : Notification.permission === 'denied' ? 'Bloqueados en los ajustes del navegador' : 'Desactivados');
  }
  async function on() {
    try {
      if (!ok()) return refresh();
      if (!cloud.on || !cloud.meId) return st('Inicia sesión primero.');
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') return st('Permiso denegado.');
      const r = await reg();
      const sub = (await r.pushManager.getSubscription()) || await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(window.TODO_CONFIG.vapidPublicKey) });
      const { error } = await cloud.sb.from('push_subs').upsert({ endpoint: sub.endpoint, user_id: cloud.meId, email: cloud.me || '', sub: sub.toJSON() });
      if (error) throw error;
      st('✔ Activados en este dispositivo');
    } catch (e) { st('Error: ' + (e.message || e)); }
  }
  async function off() {
    try {
      const s = await (await reg()).pushManager.getSubscription();
      if (s) { await cloud.sb.from('push_subs').delete().eq('endpoint', s.endpoint); await s.unsubscribe(); }
      st('Desactivados');
    } catch (e) { st('Error: ' + (e.message || e)); }
  }
  document.addEventListener('click', e => {
    if (e.target.id === 'pushOn') on(); else if (e.target.id === 'pushOff') off();
    else if (e.target.closest?.('[data-act="settings"]')) setTimeout(refresh, 300);
  });
})();
