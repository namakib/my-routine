/* Supabase sync: gives the tracker the same `window.claude.use('db' | 'user')` API it used inside
   Claude, backed by your Supabase project. Data lives in the `docs` table, one row per day + "jobs".
   Rows whose id starts with "_" are app settings and are kept away from the tracker's day state. */
(() => {
  const CFG = window.ROUTINE_CONFIG || {};
  const ready = !!(window.supabase && CFG.supabaseUrl && CFG.supabaseKey && !CFG.supabaseKey.startsWith('PASTE'));
  const sb = ready ? window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'routine-auth' },
  }) : null;
  window.routineSB = sb;

  let session = null, signedIn, signedInPromise = new Promise((r) => (signedIn = r));
  const listeners = new Set(), cache = new Map();

  function emit() {
    const docs = [...cache.entries()].filter(([id]) => !id.startsWith('_')).map(([id, data]) => ({ id, data: () => data }));
    for (const cb of listeners) { try { cb({ docs }); } catch (e) { console.error(e); } }
  }
  async function pull() {
    if (!session) return;
    const { data, error } = await sb.from('docs').select('id,data');
    if (error) { console.warn('pull failed', error.message); return; }
    cache.clear();
    for (const r of data) cache.set(r.id, r.data);
    if (!data.length) {
      // First sign-in: carry over anything already saved on this device.
      const rows = [];
      try { for (const [id, v] of Object.entries(JSON.parse(localStorage.getItem('routine-v1') || '{}'))) if (id.startsWith('day-')) rows.push({ id, data: v }); } catch (e) {}
      try { const j = JSON.parse(localStorage.getItem('routine-jobs-v1') || '[]'); if (j.length) rows.push({ id: 'jobs', data: { list: j } }); } catch (e) {}
      if (rows.length && !(await sb.from('docs').upsert(rows, { onConflict: 'user_id,id' })).error) for (const r of rows) cache.set(r.id, r.data);
    }
    emit();
    window.dispatchEvent(new Event('routine-synced'));
  }
  let channel = null;
  function live() {
    if (channel) sb.removeChannel(channel);
    channel = sb.channel('docs-' + session.user.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'docs', filter: 'user_id=eq.' + session.user.id }, (p) => {
        if (p.eventType === 'DELETE') cache.delete(p.old.id); else cache.set(p.new.id, p.new.data);
        emit();
        window.dispatchEvent(new Event('routine-synced'));
      })
      .subscribe();
  }
  // Phones pause the live connection in the background, so refresh when the app comes back.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && session) pull(); });
  addEventListener('online', () => session && pull());

  async function setDoc(id, obj) {
    await signedInPromise;
    cache.set(id, obj);
    const { error } = await sb.from('docs').upsert({ id, data: obj, updated_at: new Date().toISOString() }, { onConflict: 'user_id,id' });
    if (error) throw new Error(error.message);
    window.dispatchEvent(new CustomEvent('routine-saved', { detail: id }));
  }

  const db = {
    collection: () => ({
      doc: (id) => ({ set: (obj) => setDoc(id, obj), get: async () => ({ id, data: () => cache.get(id) }) }),
      onSnapshot: (cb) => { listeners.add(cb); if (cache.size) emit(); return () => listeners.delete(cb); },
    }),
  };
  window.claude = window.claude || {};
  window.claude.use = async (name) => {
    if (!sb) return null;
    if (name === 'db') { await signedInPromise; return db; }
    if (name === 'user') { await signedInPromise; return { id: async () => session.user.id, email: async () => session.user.email }; }
    return null;
  };
  window.RoutineSync = {
    get session() { return session; }, sb, signedIn: () => signedInPromise,
    getSetting: (id) => cache.get('_' + id), setSetting: (id, v) => setDoc('_' + id, v), pull,
    signOut: async () => { await sb.auth.signOut(); localStorage.removeItem('routine-v1'); localStorage.removeItem('routine-jobs-v1'); location.reload(); },
  };

  /* ---------- sign-in screen ---------- */
  const css = `#authwall{position:fixed;inset:0;z-index:100;background:var(--bg,#fffaf0);display:grid;place-items:center;padding:20px;overflow:auto}
#authwall .box{width:min(420px,100%);background:var(--card,#fff);border-radius:28px;padding:28px;box-shadow:0 6px 0 var(--sh,#efe4cc)}
#authwall h1{font-size:34px;margin:0 0 6px}#authwall p{margin:0 0 16px;color:var(--mute)}
#authwall input{width:100%;font:500 18px Nunito,sans-serif;padding:14px;border:3px solid var(--line,#f0e7d4);border-radius:16px;background:var(--bg);color:inherit;margin-bottom:10px}
#authwall button{width:100%;margin-top:6px}#authwall .msg{min-height:24px;margin-top:12px;font-size:16px}
#authwall .alt{background:transparent;box-shadow:none;min-height:44px;font-size:16px;color:var(--mute)}`;
  function wall() {
    if (document.getElementById('authwall')) return;
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    const el = document.createElement('div'); el.id = 'authwall';
    let mode = 'in';
    const draw = (msg = '') => {
      el.innerHTML = `<form class="box" autocomplete="on"><h1>My routine</h1>
        <p>${mode === 'in' ? 'Sign in so your Mac and phone share the same progress.' : 'Create your account. Use the same email on every device.'}</p>
        <input name="email" type="email" placeholder="Email" autocomplete="email" required>
        <input name="password" type="password" placeholder="Password (8+ characters)" minlength="8" autocomplete="${mode === 'in' ? 'current-password' : 'new-password'}" required>
        <button class="go" type="submit">${mode === 'in' ? 'Sign in' : 'Create account'}</button>
        <button class="alt" type="button" data-switch>${mode === 'in' ? 'New here? Create an account' : 'I already have an account'}</button>
        <div class="msg" role="status">${msg}</div></form>`;
    };
    el.addEventListener('click', (e) => { if (e.target.closest('[data-switch]')) { mode = mode === 'in' ? 'up' : 'in'; draw(); } });
    el.addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = new FormData(e.target), email = String(f.get('email')).trim(), password = String(f.get('password'));
      const msg = el.querySelector('.msg'); msg.textContent = 'One moment…';
      const r = mode === 'in' ? await sb.auth.signInWithPassword({ email, password })
        : await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } });
      if (r.error) { msg.textContent = r.error.message; return; }
      if (mode === 'up' && !r.data.session) { mode = 'in'; draw('Check your email and tap the link to confirm, then sign in here.'); }
    });
    draw();
    document.body.appendChild(el);
  }

  async function onSession(s) {
    const was = session?.user?.id;
    session = s;
    if (!s) { wall(); return; }
    document.getElementById('authwall')?.remove();
    if (was === s.user.id) return;
    await pull();
    live();
    signedIn(s);
  }
  if (sb) {
    sb.auth.onAuthStateChange((_ev, s) => { setTimeout(() => onSession(s), 0); });
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => sb.auth.getSession().then(({ data }) => onSession(data.session)));
    else sb.auth.getSession().then(({ data }) => onSession(data.session));
  }
})();
