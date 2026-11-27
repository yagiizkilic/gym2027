import { backend } from './backend.js';
import { parseData } from './data.js';
import { plans } from './plans.js';
import { setName } from './catalog.js';
import { chart, date, escape, exerciseHistory, moveDays, number, summarize, weekStart, weight } from './stats.js';

const configured = /^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(backend.url) &&
  /^sb_publishable_[a-zA-Z0-9_-]+$/.test(backend.publishableKey);
let root;
let localData;
let client;
let initialization;
let user;
let channel;
let profile;
let friends = [];
let friendId = '';
let friendHistory = [];
let friendExercise = '';
let oldWeek = false;
let invite;
let otpEmail = '';
let busy = false;
let status = '';
let publishing;
let refreshNumber = 0;
let sendAgain = false;
let sent = new Set();

const active = () => root?.isConnected;
const deviceKey = id => 'gym2027-share-device-' + id;
const sharingHere = (id, epoch = profile?.epoch) => {
  try { return Boolean(epoch) && localStorage.getItem(deviceKey(id)) === epoch && localStorage.getItem('gym2027-share-account') === id; }
  catch { return false; }
};

function setSharingHere(id, epoch) {
  if (epoch) {
    localStorage.setItem(deviceKey(id), epoch);
    localStorage.setItem('gym2027-share-account', id);
  } else {
    localStorage.removeItem(deviceKey(id));
    if (localStorage.getItem('gym2027-share-account') === id) localStorage.removeItem('gym2027-share-account');
  }
}

async function rpc(name, args) {
  const { data, error } = await client.rpc(name, args);
  if (error) throw error;
  return data;
}

async function init() {
  if (initialization) return initialization;
  initialization = (async () => {
    if (!window.supabase) {
      await new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = new URL('./vendor/supabase-2.119.2.js', import.meta.url).href;
        script.onload = resolve;
        script.onerror = () => { script.remove(); reject(new Error('SDK unavailable')); };
        document.head.append(script);
      });
    }
    client = window.supabase.createClient(backend.url, backend.publishableKey, {
      auth: { storageKey: 'gym2027-supabase-session', detectSessionInUrl: false },
    });
    client.auth.onAuthStateChange((_event, session) => {
      setTimeout(() => accountChanged(session?.user), 0);
    });
    const { data, error } = await client.auth.getSession();
    if (error && error.name !== 'AuthSessionMissingError') throw error;
    await accountChanged(data?.session?.user);
  })().catch(error => { initialization = undefined; throw error; });
  return initialization;
}

async function accountChanged(next) {
  if (next?.id === user?.id) return;
  const previousChannel = channel;
  channel = undefined;
  user = next;
  refreshNumber++;
  profile = undefined;
  friends = [];
  friendHistory = [];
  friendId = '';
  friendExercise = '';
  sent = new Set();
  invite = undefined;
  otpEmail = '';
  if (previousChannel) await client.removeChannel(previousChannel);
  if (!next || user?.id !== next.id) { render(); return; }
  channel = client.channel('gym-notifications-' + next.id)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'gym_friend_events', filter: 'id=eq.' + next.id }, () => refreshQuietly())
    .subscribe(state => { if (state === 'SUBSCRIBED') refreshQuietly(); });
  try {
    await refresh();
    syncSocial();
  } catch {
    status = 'Profil yüklenemedi. Bağlantıyı ve Supabase kurulumunu kontrol et.';
    render();
  }
}

async function refresh() {
  if (!user || !navigator.onLine) return;
  const version = ++refreshNumber;
  const ownId = user.id;
  const result = await rpc('gym_friends');
  if (version !== refreshNumber || user?.id !== ownId) return;
  profile = result.profile;
  friends = result.friends;
  const selected = friends.find(friend => friend.id === friendId);
  if (!selected) {
    friendId = friends[0]?.id ?? '';
    friendExercise = '';
  }
  const friend = friends.find(item => item.id === friendId);
  friendHistory = [];
  if (friend?.sharing && active()) {
    const since = new Date(moveDays(weekStart(Date.now()), -84)).toISOString();
    const received = [];
    let cursor = null;
    do {
      const rows = await rpc('gym_feed', { peer: friend.id, since, before_time: cursor ? new Date(cursor.time).toISOString() : null, before_id: cursor?.id ?? null });
      if (version !== refreshNumber || user?.id !== ownId) return;
      received.push(...rows);
      cursor = rows.length === 100 && received.length < 1000 ? rows.at(-1) : null;
    } while (cursor);
    friendHistory = received.flatMap(session => {
      try { return parseData(JSON.stringify({ day: 0, drafts: {}, history: [session] })).history; }
      catch { return []; }
    }).sort((a, b) => a.time - b.time);
  }
  render();
}

function refreshQuietly() {
  if (!user || !active() || busy) return;
  refresh().catch(() => {
    friendHistory = [];
    status = 'Paylaşılan kayıtlar alınamadı. Bağlantıyı kontrol et.';
    render();
  });
}

function compare(friend) {
  if (!friend.sharing) return '<p class="empty">Bu arkadaşın antrenman paylaşımını açmamış.</p>';
  const monday = weekStart(Date.now());
  const from = oldWeek ? moveDays(monday, -7) : monday;
  const to = moveDays(from, 7);
  const inWeek = list => list.filter(session => session.time >= from && session.time < to);
  const you = summarize(inWeek(localData().history));
  const them = summarize(inWeek(friendHistory));
  const names = [...exerciseHistory(friendHistory).keys()].sort();
  if (!names.includes(friendExercise)) friendExercise = names[0] ?? '';
  return `<label class="field">Hafta<select data-social="week"><option value="current">Bu hafta</option><option value="previous"${oldWeek ? ' selected' : ''}>Geçen hafta</option></select></label>
    <table class="compare"><thead><tr><th>Karşılaştırma</th><th>Sen</th><th>${escape(friend.name)}</th></tr></thead>
    <tbody>${[['Antrenman','workouts'], ['Set','sets'], ['Hacim (kg × tekrar)','volume']].map(([title, key]) =>
      `<tr><th scope="row">${title}</th><td>${number.format(you[key])}</td><td>${number.format(them[key])}</td></tr>`).join('')}</tbody></table>
    ${names.length ? `<h3>Hareket gelişimi</h3><label class="field">Hareket<select data-social="exercise">${names.map(name =>
      `<option${name === friendExercise ? ' selected' : ''}>${escape(name)}</option>`).join('')}</select></label><div id="friend-chart"></div>` : ''}
    <h3>Son antrenmanlar</h3>
    ${friendHistory.length ? friendHistory.slice(-12).reverse().map(session => `<details class="session-card friend-session">
      <summary>${escape(plans[session.day].title)} · ${date.format(session.time)}</summary>
      <ul class="history-list">${Object.entries(session.sets).map(([id, set]) => `<li><span>${escape(setName(session,id))}</span>
      <strong>${escape(set.kg || '—')} kg × ${escape(set.reps || '—')}</strong></li>`).join('')}${session.cardio ? '<li>Kardiyo tamamlandı</li>' : ''}</ul></details>`).join('')
      : '<p class="empty">Henüz paylaşılmış antrenman yok.</p>'}`;
}

function drawFriendChart() {
  const output = root.querySelector('#friend-chart');
  if (!output) return;
  const history = exerciseHistory(friendHistory).get(friendExercise) ?? [];
  const points = history.flatMap(({ time, entries }) => {
    const values = entries.map(({ set }) => weight(set)).filter(value => value !== null);
    return values.length ? [{ time, value: Math.max(...values) }] : [];
  });
  chart(output, points, 'kg', friendExercise + ' gelişimi');
}

function render() {
  if (!active()) return;
  if (!configured) {
    root.innerHTML = '<section class="hero dashboard-hero"><h2>Arkadaş bağlantısı bekliyor</h2><p>Arkadaş eklemek ve cihazlar arasında canlı paylaşmak için Supabase bağlantısı gerekir.</p></section><a class="card setup-link" href="https://github.com/yagiizkilic/gym2027/blob/main/SUPABASE.md">Backend kurulumunu görüntüle</a>';
    return;
  }
  if (!navigator.onLine) {
    root.innerHTML = '<p class="card empty">Arkadaş verilerini görmek için internete bağlan.</p>';
    return;
  }
  const control = busy ? ' disabled' : '';
  const feedback = `<p id="social-status" class="feedback" role="status">${escape(status)}</p>`;
  if (!user) {
    root.innerHTML = `<section class="card"><h2>E-posta ile giriş</h2>
      ${otpEmail ? `<form id="verify-form" class="form-stack"><p>Kod ${escape(otpEmail)} adresine gönderildi.</p>
        <label class="field">Giriş kodu<input name="code" required inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6,10}" maxlength="10"></label>
        <div class="actions"><button class="primary"${control}>Giriş yap</button><button type="button" data-social="reset-email"${control}>E-postayı değiştir</button></div></form>`
      : `<form id="email-form" class="form-stack"><label class="field">E-posta<input type="email" name="email" autocomplete="email" required maxlength="254"></label>
        <button class="primary"${control}>Giriş kodu gönder</button></form>`}${feedback}</section>`;
    return;
  }
  const selected = friends.find(friend => friend.id === friendId);
  root.innerHTML = `<section class="card"><div class="row-head"><h2>Arkadaş profili</h2><button type="button" data-social="logout"${control}>Çıkış yap</button></div>
    <form id="social-profile" class="form-stack"><label class="field">Görünen ad<input name="name" required maxlength="32" value="${escape(profile?.name ?? localData().name)}"></label>
    <button class="primary"${control}>Profili kaydet</button></form>
    ${profile ? `<div class="sharing"><p><strong>${profile.sharing ? 'Antrenman paylaşımı açık' : 'Antrenman paylaşımı kapalı'}</strong>
      <small>Arkadaşların paylaşılan ağırlık ve tekrarları görebilir. Vücut ölçümleri cihazda kalır.</small></p>
      <div class="actions">${!profile.sharing || !sharingHere(user.id) ? `<button data-social="enable"${control}>Bu cihazdan paylaş</button>` : ''}
      ${profile.sharing ? `<button data-social="disable"${control}>Paylaşımı kapat</button>` : ''}</div></div>` : ''}
    ${feedback}</section>
    ${profile ? `<section class="card"><h2>Davet</h2>
      <button data-social="invite"${control}>Davet kodu oluştur</button>
      ${invite ? `<div class="invite-code"><code>${escape(invite.code)}</code><button data-social="copy"${control}>Kopyala</button></div>
        <small>Bir kez kullanılabilir. Son geçerlilik ${date.format(new Date(invite.expires_at))}.</small>` : ''}
      <form id="invite-form" class="form-stack"><label class="field">Arkadaşının davet kodu<input name="code" required maxlength="36" autocapitalize="none" spellcheck="false"></label>
        <button class="primary"${control}>Arkadaş ekle</button></form></section>
    <section class="card"><h2>Arkadaşların</h2>${selected ?
      `<label class="field">Arkadaş<select data-social="friend"${control}>${friends.map(friend =>
        `<option value="${escape(friend.id)}"${friend.id === friendId ? ' selected' : ''}>${escape(friend.name)}</option>`).join('')}</select></label>
      ${compare(selected)}<button data-social="remove"${control}>Arkadaşlığı kaldır</button>` : '<p class="empty">Davet koduyla ilk arkadaşını ekle.</p>'}
    </section>` : ''}`;
  drawFriendChart();
}

export function startSocial(getLocalData) {
  localData = getLocalData;
  if (!configured || !navigator.onLine) return;
  try {
    if (localStorage.getItem('gym2027-share-account')) init().catch(() => {});
  } catch {
    // Sharing stays disabled if device preferences are unavailable.
  }
}

export function mountSocial(element, getLocalData) {
  root = element;
  localData = getLocalData;
  render();
  if (!configured || !navigator.onLine) return;
  root.addEventListener('submit', submit);
  root.addEventListener('click', click);
  root.addEventListener('change', select);
  init().then(refreshQuietly).catch(() => {
    status = 'Giriş bağlantısı açılamadı. İnterneti ve backend ayarlarını kontrol et.';
    render();
  });
}

async function run(task, message) {
  if (busy) return;
  busy = true;
  status = '';
  try { await init(); await task(); }
  catch { status = message; }
  finally { busy = false; render(); }
}

function submit(event) {
  event.preventDefault();
  const data = new FormData(event.target);
  const code = data.get('code')?.trim();
  if (event.target.id === 'email-form') run(async () => {
    const email = data.get('email').trim();
    const { error } = await client.auth.signInWithOtp({ email });
    if (error) throw error;
    otpEmail = email;
    status = 'Giriş kodu gönderildi.';
  }, 'Giriş kodu gönderilemedi. E-postayı ve Supabase e-posta ayarlarını kontrol et.');
  if (event.target.id === 'verify-form') run(async () => {
    const { data: auth, error } = await client.auth.verifyOtp({ email: otpEmail, token: code, type: 'email' });
    if (error) throw error;
    await accountChanged(auth.user);
  }, 'Kod geçersiz veya süresi dolmuş.');
  if (event.target.id === 'social-profile') run(async () => {
    const name = data.get('name').trim();
    await rpc('gym_profile', { name });
    await refresh();
    status = 'Arkadaş profili kaydedildi.';
  }, 'Profil kaydedilemedi.');
  if (event.target.id === 'invite-form') run(async () => {
    if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(code)) throw new Error();
    await rpc('gym_redeem', { token: code });
    await refresh();
    status = 'Arkadaşlık kuruldu.';
  }, 'Davet kullanılamadı. Kodun hâlâ geçerli olduğunu kontrol et.');
}

function click(event) {
  const action = event.target.closest('button')?.dataset.social;
  if (action === 'reset-email') { otpEmail = ''; status = ''; render(); }
  if (action === 'logout') run(async () => {
    const id = user.id;
    const { error } = await client.auth.signOut({ scope: 'local' });
    if (error) throw error;
    setSharingHere(id, false);
    await accountChanged(undefined);
  }, 'Çıkış yapılamadı.');
  if (action === 'invite') run(async () => { invite = await rpc('gym_invite'); }, 'Davet oluşturulamadı.');
  if (action === 'copy' && invite) navigator.clipboard.writeText(invite.code)
    .then(() => { status = 'Davet kodu kopyalandı.'; render(); }).catch(() => {});
  if (action === 'enable' && confirm('Bu cihazdaki antrenman geçmişi Supabase’e yüklenecek ve eşleştiğin arkadaşlarınla paylaşılacak. Paylaşım açılsın mı?')) run(async () => {
    const epoch = await rpc('gym_sharing', { enabled: true });
    setSharingHere(user.id, epoch);
    sent.clear();
    await refresh();
    await syncSocial();
  }, 'Paylaşım başlatılamadı. Yeniden dene.');
  if (action === 'disable') run(async () => {
    setSharingHere(user.id, false);
    await rpc('gym_sharing', { enabled: false });
    sent.clear();
    await refresh();
    status = 'Paylaşım kapatıldı ve sunucudaki paylaşılan antrenmanların kaldırıldı.';
  }, 'Paylaşım sunucuda kapatılamadı. Bağlantı kurulduğunda tekrar dene.');
  if (action === 'remove' && confirm('Bu arkadaşlık kaldırılsın mı?')) run(async () => {
    await rpc('gym_remove', { peer: friendId });
    await refresh();
  }, 'Arkadaşlık kaldırılamadı.');
}

function select(event) {
  const { target } = event;
  if (target.dataset.social === 'friend') {
    friendId = target.value;
    friendExercise = '';
    friendHistory = [];
    refreshQuietly();
  }
  if (target.dataset.social === 'week') {
    oldWeek = target.value === 'previous';
    render();
  }
  if (target.dataset.social === 'exercise') {
    friendExercise = target.value;
    drawFriendChart();
  }
}

async function workoutPayload(session) {
  const sets = Object.fromEntries(Object.entries(session.sets).sort().map(([id, set]) => [id, { kg: set.kg, reps: set.reps, done: set.done }]));
  const selected = Object.fromEntries(Object.entries(session.selected ?? {}).sort());
  const workout = { day: session.day, time: session.time, sets, cardio: session.cardio, selected };
  const bytes = new TextEncoder().encode(JSON.stringify(workout));
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return { id: Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join(''), ...workout };
}

export function syncSocial() {
  if (!configured || !user || !profile?.sharing || !navigator.onLine || !sharingHere(user.id)) return;
  if (publishing) { sendAgain = true; return publishing; }
  const owner = user.id;
  const epoch = profile.epoch;
  const allowed = () => user?.id === owner && profile?.epoch === epoch && sharingHere(owner, epoch);
  publishing = (async () => {
    const batch = [];
    const cutoff = moveDays(weekStart(Date.now()), -84);
    for (const session of localData().history) {
      if (session.time < cutoff || sent.has(session) || !allowed()) continue;
      batch.push({ session, payload: await workoutPayload(session) });
      if (batch.length === 30) await flush();
    }
    await flush();

    async function flush() {
      if (!batch.length || !allowed()) return;
      await rpc('gym_publish', { expected_owner: owner, consent: epoch, batch: batch.map(entry => entry.payload) });
      if (user?.id === owner) batch.forEach(entry => sent.add(entry.session));
      batch.length = 0;
    }
  })().catch(() => {
    status = 'Antrenmanlar cihazda. Bağlantı kurulduğunda paylaşım yeniden denenecek.';
    render();
  }).finally(() => {
    publishing = undefined;
    if (sendAgain) { sendAgain = false; syncSocial(); }
  });
  return publishing;
}

window.addEventListener('online', () => {
  if (active()) mountSocial(root, localData);
  else startSocial(localData);
  syncSocial();
});
window.addEventListener('offline', () => { friendHistory = []; refreshNumber++; render(); });
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) { refreshQuietly(); syncSocial(); }
});
if (configured) setInterval(() => {
  if (!document.hidden) { refreshQuietly(); syncSocial(); }
}, 45_000);
