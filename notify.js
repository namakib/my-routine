/* Notifications: this device subscribes to Web Push, and the app keeps the next 36 hours of reminders
   in Supabase. A server job sends each one on time, even when the app is closed. */
(() => {
  const CFG = window.ROUTINE_CONFIG || {};
  const KINDS = [
    ['blocks', 'Each block starts', 'Gym, learning, problems, lunch, sleep… a note when each one begins.'],
    ['heads', '5-minute heads-up', 'A quick warning before learning, problems, building and job applications.'],
    ['problems', 'Next problem', 'When it is time to move on to the next problem.'],
    ['bedtime', 'Before bed', 'Your bedtime checklist and "rate your day", 30 minutes before sleep.'],
    ['streak', 'Streak saver', 'At 9 pm, only if today\'s problems are not finished yet.'],
    ['jobs', 'Job hunt goal', 'Friday evening, only if you are behind on this week\'s applications.'],
  ];
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const pushOK = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  let reg = null, subscribed = false, lastSync = '', busy = false;

  const settings = () => ({ blocks: true, heads: true, problems: true, bedtime: true, streak: true, jobs: true, ...(window.RoutineSync?.getSetting('notify') || {}) });
  const b64 = (s) => { const p = '='.repeat((4 - (s.length % 4)) % 4), r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(r, (c) => c.charCodeAt(0)); };

  if ('serviceWorker' in navigator) {
    // When a new version of the app is published, switch to it right away.
    const hadController = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController && !reloaded) { reloaded = true; location.reload(); } });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg?.update().catch(() => {}); });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(async (r) => {
      reg = r;
      const sub = await r.pushManager?.getSubscription?.().catch(() => null);
      subscribed = !!sub && Notification.permission === 'granted';
      if (sub) saveSub(sub);
      rerender();
    }).catch((e) => console.warn('service worker', e));
  }
  async function saveSub(sub) {
    await window.RoutineSync?.signedIn();
    const device = isIOS ? 'iPhone/iPad' : /Mac/.test(navigator.userAgent) ? 'Mac' : 'Browser';
    await window.routineSB.from('push_subs').upsert({ endpoint: sub.endpoint, subscription: sub.toJSON(), device }, { onConflict: 'endpoint' });
  }
  async function enable() {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { toast('Notifications are blocked. Allow them in Settings for this app.'); rerender(); return; }
    reg = reg || (await navigator.serviceWorker.ready);
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(CFG.vapidPublicKey) });
    await saveSub(sub);
    subscribed = true;
    schedule(true);
    toast('Notifications are on for this device.');
    rerender();
  }
  async function disable() {
    const sub = await reg?.pushManager.getSubscription();
    if (sub) { await window.routineSB.from('push_subs').delete().eq('endpoint', sub.endpoint); await sub.unsubscribe(); }
    subscribed = false; rerender();
  }
  async function test() {
    await window.routineSB.from('reminders').insert({ id: 'test-' + Date.now(), fire_at: new Date().toISOString(), title: 'Test from My routine', body: 'Notifications work! They will arrive on every device you turned them on.', url: '#now' });
    toast('Sent. It should arrive within about a minute. You can lock your phone.');
  }

  /* ---------- build the reminder list ---------- */
  function build() {
    const A = window.RoutineApp; if (!A || !A.PLAN.length) return [];
    const on = settings(), out = [], now = Date.now(), until = now + 36 * 3600e3;
    const add = (id, when, title, body, url = '#now') => { const t = when.getTime(); if (t > now + 30e3 && t < until) out.push({ id, fire_at: when.toISOString(), title, body: String(body || '').slice(0, 240), url }); };
    for (let k = 0; k < 2; k++) {
      const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + k);
      const ds = A.ymd(d), tp = A.planFor(d), blocks = A.blocksFor(d, tp), rest = A.isRestDay(d);
      const at = (min) => { const x = new Date(d); x.setMinutes(min); return x; };
      const st = tp ? A.state[A.key(tp.day)] || { p: {}, n: {} } : { p: {}, n: {} };
      const solved = tp ? tp.problems.filter((id) => st.p?.[id]).length : 0, need = tp ? A.need(tp) : 0;
      blocks.forEach((b, i) => {
        if (b.s === 0 || b.name === (A.S.gapName || 'Free time')) return;
        let body = b.note || '';
        if (b.type === 'learn' && tp) body = 'Today: ' + tp.topic + '. ' + (tp.learn || []).slice(0, 2).join(' · ');
        if (b.type === 'problems' && tp) body = (need - solved > 0 ? (need - solved) + ' problem' + (need - solved > 1 ? 's' : '') + ' to go' : 'All solved! Try one again from memory') + ' · ' + tp.problems.map((id) => A.P[id]?.title || id).slice(0, 3).join(', ');
        if (b.type === 'js' && tp?.jsTopic) body = (tp.track ? tp.track + ': ' : '') + tp.jsTopic;
        if (b.type === 'build' && tp) body = tp.build || tp.practice || body;
        if (i > 0 && blocks[i - 1].type === 'sleep' && tp) body = 'Day ' + tp.day + ' of ' + A.PLAN.length + ' · ' + tp.topic + (rest ? ' · Rest day, everything is optional' : '');
        if (on.blocks) add('b-' + ds + '-' + b.s, at(b.s), b.name + ' · ' + A.hm(b.s) + '–' + A.hm(b.e), body, b.type === 'problems' && tp ? '#problems' : '#now');
        const important = ['learn', 'problems', 'js', 'build'].includes(b.type) || b.icon === 'envelope';
        if (on.heads && important) add('h-' + ds + '-' + b.s, at(b.s - 5), 'In 5 minutes: ' + b.name, body);
        if (b.type === 'sleep' && on.bedtime) {
          const items = A.checklistFor(d), done = items.filter((c) => st.n?.[c.id]).length;
          add('bed-' + ds, at(b.s - 30), 'Before bed', (items.length - done > 0 ? (items.length - done) + ' checklist item' + (items.length - done > 1 ? 's' : '') + ' left. ' : 'Checklist done! ') + (st.rating ? '' : 'Rate your day and note what was hard.'), '#today');
        }
      });
      if (tp && on.problems) {
        A.slots(tp, blocks).forEach((x, i) => { if (i > 0 && !st.p?.[x.id]) add('p-' + ds + '-' + x.id, at(x.s), 'Next: problem ' + (i + 1) + ' of ' + tp.problems.length, (A.P[x.id]?.title || x.id) + ' · until ' + A.hm(x.e), '#p-' + x.id); });
      }
      if (tp && on.streak && need && solved < need && !rest) add('s-' + ds, at(21 * 60), 'Keep your streak going', (need - solved) + ' of ' + need + ' problems left today. Even one more counts!', '#problems');
      if (on.jobs && d.getDay() === 5 && ds >= '2027-01-04') {
        const js = A.jobStats();
        if (js.week < js.goal) add('j-' + ds, at(17 * 60 + 30), 'Job hunt check-in', js.week + ' of ' + js.goal + ' applications this week. Send a couple more before the weekend!', '#progress');
      }
    }
    return out;
  }
  let timer = 0;
  function schedule(force) { clearTimeout(timer); timer = setTimeout(() => sync(force), force ? 0 : 2500); }
  async function sync(force) {
    if (busy || !window.RoutineSync?.session || !window.RoutineApp) return;
    const list = build(), sig = JSON.stringify(list);
    if (!force && sig === lastSync) return;
    busy = true;
    try {
      const sb = window.routineSB;
      const del = await sb.from('reminders').delete().eq('sent', false).gte('fire_at', new Date().toISOString()).not('id', 'like', 'test-%');
      if (del.error) throw del.error;
      if (list.length) { const ins = await sb.from('reminders').upsert(list, { onConflict: 'user_id,id', ignoreDuplicates: true }); if (ins.error) throw ins.error; }
      lastSync = sig;
    } catch (e) { console.warn('reminders', e.message || e); }
    busy = false;
  }
  addEventListener('routine-ready', () => window.RoutineSync?.signedIn().then(() => schedule(true)));
  addEventListener('routine-saved', () => schedule());
  addEventListener('routine-synced', () => { schedule(); rerender(); });
  document.addEventListener('visibilitychange', () => !document.hidden && schedule());
  setInterval(() => schedule(true), 30 * 60e3);

  /* ---------- the settings card on the Progress page ---------- */
  function toast(t) { const c = document.createElement('div'); c.className = 'cheer'; c.textContent = t; document.body.appendChild(c); setTimeout(() => c.remove(), 3000); }
  function rerender() { const box = document.getElementById('deskbox'); if (box && box.dataset.rn) render(box); }
  function render(box) {
    box.dataset.rn = '1';
    const ic = window.RoutineApp?.ic || (() => '');
    const on = settings(), email = window.RoutineSync?.session?.user?.email || '';
    let top;
    if (isIOS && !standalone) {
      top = '<div class="drow"><span class="dico">' + ic('home') + '</span><div><b>Add to your Home Screen first</b><small>In Safari tap <b>Share</b> → <b>Add to Home Screen</b>, then open My routine from its icon. iPhone only allows notifications for apps on the Home Screen.</small></div></div>';
    } else if (!pushOK) {
      top = '<div class="drow"><span class="dico">' + ic('envelope') + '</span><div><b>Notifications are not available here</b><small>On a Mac use Safari → File → Add to Dock, or Chrome. On iPhone use Safari and add it to your Home Screen.</small></div></div>';
    } else {
      top = '<div class="drow"><span class="dico">' + ic('envelope') + '</span><div><b>Notifications on this device</b><small>' + (subscribed ? 'On. Reminders arrive even when the app is closed.' : Notification.permission === 'denied' ? 'Blocked. Allow notifications for this app in Settings, then come back.' : 'Turn on to get reminders here.') + '</small></div>' +
        '<button class="' + (subscribed ? 'yay' : 'go') + '" data-nenable>' + (subscribed ? 'On' : 'Turn on') + '</button></div>' +
        (subscribed ? '<div class="drow"><span class="dico">' + ic('rocket') + '</span><div><b>Send a test</b><small>Arrives on every device with notifications on, within about a minute.</small></div><button data-ntest>Test</button></div>' : '');
    }
    const kinds = '<div class="checks" style="margin-top:6px">' + KINDS.map(([k, t, d]) => '<label><input type="checkbox" data-nkind="' + k + '"' + (on[k] ? ' checked' : '') + '><span><b style="font:600 18px Fredoka,sans-serif;display:block">' + t + '</b><small class="muted" style="font-size:15px">' + d + '</small></span></label>').join('') + '</div>';
    box.innerHTML = top + '<div class="drow" style="display:block"><b>What to remind me about</b><small>Applies to all your devices.</small>' + kinds + '</div>' +
      '<div class="drow"><span class="dico">' + ic('laptop') + '</span><div><b>Synced</b><small>Signed in as ' + (email.replace(/[<>&]/g, '') || '…') + '. Your Mac and phone share the same progress.</small></div><button data-nout>Sign out</button></div>';
  }
  document.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-nenable],[data-ntest],[data-nout]'); if (!t) return;
    e.preventDefault(); e.stopPropagation();
    try {
      if ('nenable' in t.dataset) await (subscribed ? disable() : enable());
      if ('ntest' in t.dataset) await test();
      if ('nout' in t.dataset) await window.RoutineSync.signOut();
    } catch (err) { toast('Something went wrong: ' + (err.message || err)); }
  }, true);
  document.addEventListener('change', async (e) => {
    const k = e.target.dataset?.nkind; if (!k) return;
    const s = settings(); s[k] = e.target.checked;
    await window.RoutineSync.setSetting('notify', s).catch(() => toast('Could not save. Check your connection.'));
    schedule(true);
  });
  window.RoutineNotify = { render, schedule, build };
})();
