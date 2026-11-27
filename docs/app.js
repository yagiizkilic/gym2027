import { plans } from './plans.js';
import { catalog, choices, setName } from './catalog.js';
import { checkpointKey, initial, legacyKey, mergeData, numeric, parseData, storageKey } from './data.js';
import { backfillRecords, chart, escape, exerciseHistory, moveDays, number, recommendation, sessionRecords, repetitions, streak, summarize, volume, weekStart, weight } from './stats.js';
import { mountSocial, startSocial, syncSocial } from './social.js';

const $ = selector => document.querySelector(selector);
const screen = $('#screen');
const letters = 'ABCD';
const dateTime = new Intl.DateTimeFormat('tr-TR', { dateStyle: 'medium', timeStyle: 'short' });
const monthName = new Intl.DateTimeFormat('tr-TR', { month: 'long', year: 'numeric' });

let state = initial();
let storageReadFailed = false;
try {
  const saved = localStorage.getItem(storageKey) ?? localStorage.getItem(legacyKey) ?? localStorage.getItem(checkpointKey);
  if (saved) state = parseData(saved);
} catch {
  storageReadFailed = true;
  $('#storage-alert').textContent = 'Cihazdaki kayıt okunamadı. Üzerine yazmayı önlemek için otomatik kayıt durduruldu.';
  $('#storage-alert').hidden = false;
}

let deviceConflict = false;
let indexedHistory = exerciseHistory(state.history);
let bests = backfillRecords(state.history);
const emptyDraft = () => ({ sets: {}, selected: {}, cardio: false });
const draft = () => state.drafts[state.day] ??= emptyDraft();
const emptySet = () => ({ kg: '', reps: '', done: false });
const getSet = id => draft().sets[id] ??= emptySet();

function save({ checkpoint = false, share = false } = {}) {
  if (storageReadFailed || deviceConflict) return false;
  try {
    const previous = localStorage.getItem(storageKey);
    if (previous && JSON.parse(previous).revision > state.revision) {
      markConflict();
      return false;
    }
    const next = { ...state, revision: state.revision + 1 };
    localStorage.setItem(storageKey, JSON.stringify(next));
    state.revision = next.revision;
    $('#storage-alert').hidden = true;
    if (checkpoint) {
      try { localStorage.setItem(checkpointKey, JSON.stringify(next)); }
      catch { $('#storage-alert').textContent = 'Kayıt saklandı. Otomatik yedek için cihazda yeterli alan yok.'; $('#storage-alert').hidden = false; }
    }
    if (share) syncSocial();
    return true;
  } catch {
    $('#storage-alert').textContent = 'Cihaza kayıt yapılamadı. Ayarlar’dan JSON yedeği alabilirsin.';
    $('#storage-alert').hidden = false;
    return false;
  }
}

function markConflict() {
  deviceConflict = true;
  $('#storage-alert').textContent = 'GYM 2027 başka bir sekmede güncellendi. Güncel kayıtlarla devam etmek için sayfayı yenile.';
  $('#storage-alert').hidden = false;
}

window.addEventListener('storage', event => { if (event.key === storageKey) markConflict(); });

function updateProgress() {
  const completed = Object.values(draft().sets).filter(set => set.done).length;
  const progress = $('#progress');
  progress.value = completed;
  $('#progress-label').textContent = completed + ' / ' + progress.max;
  $('#finish').disabled = completed === 0 && !draft().cardio;
}

function exerciseCard(exercise, slot) {
  const active = draft();
  const name = active.selected?.[slot] ?? exercise.name;
  const previous = indexedHistory.get(name);
  const last = new Map(previous?.at(-1).entries.map(entry => [entry.index, entry.set]));
  const suggestion = recommendation(previous, exercise.sets, exercise.reps);
  const { group, guide } = catalog[name];
  const hasInput = Object.entries(active.sets).some(([id, set]) => id.startsWith(slot + '-') && (set.done || set.kg || set.reps));
  return `<section class="card exercise-card" id="card-${slot}" aria-labelledby="exercise-${slot}">
    <header class="exercise-head">
      <div><p class="exercise-meta">${escape(group)} <span>·</span> ${exercise.sets} × ${escape(exercise.reps)}</p>
      <h3 id="exercise-${slot}">${escape(name)}</h3></div>
      ${last.size ? `<button class="quiet copy-last" data-copy="${slot}" aria-label="${escape(name)}, önceki setleri kopyala">Önceki</button>` : ''}
    </header>
    ${suggestion ? `<p class="coach"><strong>${number.format(suggestion.from)} kg → yaklaşık ${number.format(suggestion.to)} kg</strong>
      <span>Son iki antrenmanda hedefi tamamladın. Formun iyiyse ekipmandaki en küçük artışı dene.</span></p>` : ''}
    <div class="set-row set-head" aria-hidden="true"><span>Set</span><span>Kg</span><span>Tekrar</span><span>Bitti</span></div>
    ${Array.from({ length: exercise.sets }, (_, index) => {
      const id = slot + '-' + index;
      const set = active.sets[id] ?? emptySet();
      const prior = last.get(index);
      const label = escape(name) + ', set ' + (index + 1);
      return `<div class="set-row" data-done="${set.done}">
        <span class="set-index">${index + 1}</span>
        <div class="metric-cell"><input aria-label="${label}, kilo" data-set="${id}" data-field="kg" inputmode="decimal" maxlength="8" placeholder="—" value="${escape(set.kg)}">
        ${prior?.kg ? `<small>Son ${escape(prior.kg)}</small>` : ''}</div>
        <div class="metric-cell"><input aria-label="${label}, tekrar" data-set="${id}" data-field="reps" inputmode="numeric" maxlength="4" placeholder="—" value="${escape(set.reps)}">
        ${prior?.reps ? `<small>Son ${escape(prior.reps)}</small>` : ''}</div>
        <button class="done" data-done-set="${id}" aria-label="${label}, tamamlandı" aria-pressed="${set.done}">✓</button>
      </div>`;
    }).join('')}
    <details class="exercise-tools"><summary>Teknik ve alternatifler</summary>
      <p>${escape(guide)}</p>
      <label class="field">Hareket seç<select data-swap="${slot}"${hasInput ? ' disabled' : ''}>${choices(state.day, slot).map(choice =>
        `<option${choice === name ? ' selected' : ''}>${escape(choice)}</option>`).join('')}</select></label>
      <small data-swap-note${hasInput ? '' : ' hidden'}>Girdi olan harekette setleri ve tamamlanma işaretlerini temizleyince değişiklik yapabilirsin.</small>
    </details>
  </section>`;
}

function training() {
  const plan = plans[state.day];
  const total = plan.exercises.reduce((sum, exercise) => sum + exercise.sets, 0);
  screen.innerHTML = `
    <div class="page-heading"><div><p class="eyebrow">A–D PROGRAMI</p><h1>Antrenman</h1></div><a class="quiet shortcut" href="#finish">Bitir</a></div>
    <div class="days" role="group" aria-label="Antrenman günü">${plans.map((_, index) =>
      `<button data-day="${index}" aria-pressed="${index === state.day}">${letters[index]}</button>`).join('')}
    </div>
    <section class="hero">
      <div class="hero-copy"><p class="eyebrow">GÜN ${letters[state.day]} <span>·</span> ${plan.exercises.length} HAREKET</p>
      <h2>${escape(plan.title)}</h2></div>
      <div class="progress-label"><small>Tamamlanan set</small><strong id="progress-label"></strong></div>
      <progress id="progress" max="${total}" aria-label="Tamamlanan setler"></progress>
    </section>
    <div class="toolbar section-head"><h2>Hareketler</h2><button class="quiet" data-action="start-rest">${state.restSeconds} sn dinlen</button></div>
    ${plan.exercises.map(exerciseCard).join('')}
    <section class="card row-head"><h2>Kardiyo <small>· ${plan.cardio} dk</small></h2>
      <button data-action="cardio" aria-pressed="${draft().cardio}">${draft().cardio ? '✓ Tamamlandı' : 'Tamamla'}</button>
    </section>
    <button class="primary finish" id="finish" data-action="finish">Antrenmanı kaydet</button>`;
  updateProgress();
}

let historyLimit = 20;
function history() {
  const visible = state.history.slice(-historyLimit).reverse();
  screen.innerHTML = `<div class="page-heading"><div><p class="eyebrow">${state.history.length} ANTRENMAN</p><h1>Geçmiş</h1></div></div>
    ${visible.length ? visible.map(session => {
      const plan = plans[session.day];
      const prs = (session.records ?? []).filter(record => typeof record?.name === 'string' && Number.isFinite(record.kg));
      return `<details class="card session-card"><summary><span><strong>${letters[session.day]} · ${escape(plan.title)}</strong>
        <small>${dateTime.format(session.time)} · ${Object.keys(session.sets).length} set${session.cardio ? ' · Kardiyo' : ''}</small></span>
        ${prs.length ? `<span class="tag">${prs.length} rekor</span>` : ''}</summary>
        <ul class="history-list">${Object.entries(session.sets).map(([id, set]) =>
          `<li><span>${escape(setName(session, id))} <small>· Set ${Number(id.split('-')[1]) + 1}</small></span>
          <strong>${escape(set.kg || '—')} kg × ${escape(set.reps || '—')}</strong></li>`).join('')}
          ${session.cardio ? `<li>Kardiyo <strong>${plan.cardio} dk</strong></li>` : ''}</ul>
        ${prs.length ? `<p class="coach">${prs.map(record => `<span>${escape(record.name)} · ${number.format(record.kg)} kg</span>`).join('')}</p>` : ''}
      </details>`;
    }).join('') : '<p class="card empty">Kaydedilen antrenmanların burada görünür.</p>'}
    ${visible.length < state.history.length ? '<button data-action="older">Daha eski kayıtlar</button>' : ''}`;
}

const metric = (value, title) => `<div class="stat"><strong>${number.format(value)}</strong><span>${title}</span></div>`;

function exerciseChart() {
  const kind = $('#metric').value;
  const name = $('#exercise').value;
  const points = (indexedHistory.get(name) ?? []).flatMap(({ time, entries }) => {
    const values = entries.map(({ set }) => set).filter(set => weight(set) !== null && (kind === 'weight' || repetitions(set) !== null));
    if (!values.length) return [];
    return [{ time, value: kind === 'weight' ? Math.max(...values.map(weight)) : values.reduce((sum, set) => sum + volume(set), 0) }];
  });
  chart($('#chart-output'), points, kind === 'weight' ? 'kg' : 'kg × tekrar', name + ' gelişimi');
}

function measurementsChart() {
  const kind = $('#measure-metric').value;
  chart($('#measure-chart'), state.measurements.filter(entry => entry[kind] !== null)
    .slice().sort((a, b) => a.time - b.time).map(entry => ({ time: entry.time, value: entry[kind] })),
  kind === 'kg' ? 'kg' : 'cm', kind === 'kg' ? 'Vücut ağırlığı' : 'Bel çevresi');
}

function monthReport() {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth() + Number($('#report-month').value), 1).getTime();
  const until = new Date(now.getFullYear(), now.getMonth() + Number($('#report-month').value) + 1, 1).getTime();
  const current = summarize(state.history.filter(session => session.time >= from && session.time < until));
  const previous = summarize(state.history.filter(session => session.time >= new Date(new Date(from).getFullYear(), new Date(from).getMonth() - 1, 1).getTime() && session.time < from));
  const top = Object.entries(current.groups).sort((a, b) => b[1] - a[1])[0];
  const delta = current.workouts - previous.workouts;
  const body = ['kg', 'waist'].flatMap(key => {
    const entries = state.measurements.filter(entry => entry.time >= from && entry.time < until && entry[key] !== null).sort((a, b) => a.time - b.time);
    return entries.length > 1 ? [number.format(entries.at(-1)[key] - entries[0][key]) + (key === 'kg' ? ' kg' : ' cm')] : [];
  });
  $('#report-output').innerHTML = `<div class="stat-grid">${metric(current.workouts, 'Antrenman')}${metric(current.sets, 'Set')}${metric(current.records, 'Rekor')}</div>
    <p class="report-line">Toplam hacim <strong>${number.format(current.volume)} kg × tekrar</strong></p>
    <p class="report-line">Önceki aya göre <strong>${delta > 0 ? '+' : ''}${delta} antrenman</strong></p>
    ${top ? `<p class="report-line">En çok çalışılan grup <strong>${escape(top[0])} · ${top[1]} set</strong></p>` : ''}
    ${body.length ? `<p class="report-line">Ölçüm değişimi <strong>${body.join(' · ')}</strong></p>` : ''}`;
}

function progress() {
  const monday = weekStart(Date.now());
  const weekly = new Map();
  for (const session of state.history) {
    const stamp = weekStart(session.time);
    if (!weekly.has(stamp)) weekly.set(stamp, []);
    weekly.get(stamp).push(session);
  }
  const week = summarize(weekly.get(monday) ?? []);
  const recent = state.history.at(-1);
  const recentId = recent && Object.keys(recent.sets)[0];
  const defaultName = recentId && setName(recent, recentId);
  const now = new Date();
  screen.innerHTML = `<div class="page-heading"><div><p class="eyebrow">ANTRENMAN ANALİZİ</p><h1>Gelişim</h1></div></div>
    <section class="hero dashboard-hero"><h2>Bu hafta</h2>
      <div class="stat-grid">${metric(week.workouts, 'Antrenman')}${metric(week.sets, 'Set')}${metric(streak(state.history), 'Hafta seri')}</div></section>
    <section class="card"><h2>Hareket gelişimi</h2><div class="field-grid">
      <label class="field">Hareket<select id="exercise">${Object.keys(catalog).sort((a, b) => a.localeCompare(b)).map(name =>
        `<option${name === defaultName ? ' selected' : ''}>${escape(name)}</option>`).join('')}</select></label>
      <label class="field">Ölçüm<select id="metric"><option value="weight">En yüksek ağırlık</option><option value="volume">Set hacmi</option></select></label>
    </div><div id="chart-output"></div></section>
    <section class="card"><h2>Haftalık hacim</h2><p class="muted">${number.format(week.volume)} kg × tekrar bu hafta</p><div id="weekly-chart"></div></section>
    <section class="card"><h2>Kas grupları</h2><p class="muted">Bu haftaki birincil kas grubu setleri</p>
      ${Object.keys(week.groups).length ? `<div class="muscles">${Object.entries(week.groups).sort((a, b) => b[1] - a[1]).map(([name, sets]) =>
        `<div><span>${escape(name)}</span><meter min="0" max="${week.sets}" value="${sets}" aria-label="${escape(name)} setleri"></meter><strong>${sets}</strong></div>`).join('')}</div>` : '<p class="empty">Bu hafta henüz set kaydı yok.</p>'}</section>
    <section class="card"><h2>Vücut ölçümleri</h2>
      <form id="measure-form" class="measurement-form"><div class="field-grid">
        <label class="field">Kilo (kg)<input name="kg" inputmode="decimal" maxlength="8" placeholder="—"></label>
        <label class="field">Bel çevresi (cm)<input name="waist" inputmode="decimal" maxlength="8" placeholder="—"></label></div>
        <button class="primary" type="submit">Ölçümü kaydet</button><span id="measure-note" role="status"></span>
      </form>
      <label class="field">Grafik<select id="measure-metric"><option value="kg">Kilo</option><option value="waist">Bel çevresi</option></select></label><div id="measure-chart"></div>
    </section>
    <section class="card"><h2>Aylık rapor</h2><label class="field">Ay<select id="report-month">${Array.from({length: 12}, (_, index) =>
      `<option value="${-index}">${monthName.format(new Date(now.getFullYear(), now.getMonth() - index, 1))}</option>`).join('')}</select></label><div id="report-output"></div></section>`;
  exerciseChart();
  const latestWeek = Array.from(weekly.keys()).reduce((first, time) => Math.min(first, time), monday);
  chart($('#weekly-chart'), weekly.size ? Array.from({length: 12}, (_, index) => moveDays(monday, (index - 11) * 7))
    .filter(time => time >= latestWeek).map(time => ({ time, value: summarize(weekly.get(time) ?? []).volume })) : [], 'kg × tekrar', 'Haftalık hacim');
  measurementsChart();
  monthReport();
}

function applyTheme() {
  document.documentElement.dataset.theme = state.theme;
  const dark = state.theme === 'dark' || (state.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  $('meta[name=theme-color]').content = dark ? '#111315' : '#f1f3ee';
}

function settings() {
  screen.innerHTML = `<div class="page-heading"><div><p class="eyebrow">GYM 2027 · V2.0</p><h1>Ayarlar</h1></div></div>
    <section class="card"><h2>Profil ve görünüm</h2>
      <form id="profile-form" class="form-stack"><label class="field">Görünen ad<input name="name" maxlength="32" value="${escape(state.name)}" autocomplete="nickname"></label>
      <label class="field">Tema<select id="theme">${[['system','Cihaz ayarı'],['dark','Koyu'],['light','Açık']].map(([value,label]) =>
        `<option value="${value}"${state.theme === value ? ' selected' : ''}>${label}</option>`).join('')}</select></label>
      <label class="field">Varsayılan dinlenme<select id="rest-duration">${[60, 90, 120, 180].map(seconds =>
        `<option value="${seconds}"${state.restSeconds === seconds ? ' selected' : ''}>${seconds} sn</option>`).join('')}</select></label>
      <button class="primary" type="submit">Adı kaydet</button><p id="profile-note" role="status"></p></form>
    </section>
    <section class="card"><h2>Yedek ve aktarım</h2><p class="muted">Uygulama tamamlanan antrenman ve ölçümlerden sonra cihazda bir yedek tutar. Başka telefona taşımak için JSON dosyasını indir.</p>
      <div class="actions"><button data-action="export">Yedeği indir</button><label class="file-button">Yedeği içe aktar<input class="sr" id="import" type="file" accept=".json,application/json"></label>
      ${localCheckpoint() ? '<button class="quiet" data-action="restore">Cihaz yedeğini birleştir</button>' : ''}</div>
      <p class="muted">İçe aktarma mevcut geçmişi korur. Çakışan taslak alanlarında bu cihazın girdisi kullanılır.</p><p id="backup-note" role="status"></p>
    </section>`;
}

function localCheckpoint() {
  try { return localStorage.getItem(checkpointKey); }
  catch { return null; }
}

function applyBackup(raw) {
  try {
    const incoming = parseData(raw);
    if (storageReadFailed) {
      const damaged = localStorage.getItem(storageKey);
      if (damaged) localStorage.setItem(storageKey + '-unreadable', damaged);
      localStorage.removeItem(storageKey);
      storageReadFailed = false;
    }
    state = mergeData(state, incoming);
    indexedHistory = exerciseHistory(state.history);
    bests = backfillRecords(state.history);
    $('#backup-note').textContent = save({ checkpoint: true, share: true })
      ? 'Yedek mevcut kayıtlarla birleştirildi.' : 'Yedek bu oturuma eklendi. Kalıcı olarak kaydedilemedi.';
  } catch {
    $('#backup-note').textContent = 'Bu dosya geçerli bir GYM 2027 yedeği değil.';
  }
}

const routes = { '#antrenman': training, '#gecmis': history, '#gelisim': progress, '#arkadas': social, '#ayarlar': settings };
function social() {
  screen.innerHTML = '<div class="page-heading"><div><p class="eyebrow">BERABER ANTRENMAN</p><h1>Arkadaşlar</h1></div></div><div id="social"></div>';
  mountSocial($('#social'), () => state);
}

function render() {
  const route = Object.hasOwn(routes, location.hash) ? location.hash : '#antrenman';
  for (const link of document.querySelectorAll('[data-nav]')) {
    if (link.hash === route) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  routes[route]();
}

function updateTimer() {
  $('#rest').hidden = !state.restUntil;
  if (!state.restUntil) return;
  const seconds = Math.max(0, Math.ceil((state.restUntil - Date.now()) / 1000));
  const remaining = $('#remaining');
  if (seconds === 0 && remaining.textContent !== 'Süre doldu') {
    $('#timer-alert').textContent = 'Dinlenme süresi doldu.';
    navigator.vibrate?.(180);
  }
  const text = seconds ? Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0') : 'Süre doldu';
  if (remaining.textContent !== text) remaining.textContent = text;
}

function setRest(until, options) {
  state.restUntil = until;
  $('#timer-alert').textContent = '';
  save(options);
  updateTimer();
}

function updateSwap(slot) {
  const select = screen.querySelector('[data-swap="' + slot + '"]');
  select.disabled = Object.entries(draft().sets).some(([id, set]) => id.startsWith(slot + '-') && (set.done || set.kg || set.reps));
  select.closest('details').querySelector('[data-swap-note]').hidden = !select.disabled;
}

screen.addEventListener('input', ({ target }) => {
  if (!target.dataset.set) return;
  const { field } = target.dataset;
  const pattern = field === 'kg' ? /^\d*(?:[,.]\d*)?$/ : /^\d*$/;
  const set = getSet(target.dataset.set);
  if (!pattern.test(target.value)) {
    target.value = set[field];
    return;
  }
  set[field] = target.value;
  save();
  updateSwap(target.dataset.set.split('-')[0]);
});

screen.addEventListener('change', async ({ target }) => {
  if (target.matches('#exercise, #metric')) exerciseChart();
  if (target.id === 'measure-metric') measurementsChart();
  if (target.id === 'report-month') monthReport();
  if (target.id === 'theme') { state.theme = target.value; save(); applyTheme(); }
  if (target.id === 'rest-duration') { state.restSeconds = Number(target.value); save(); }
  if (target.dataset.swap !== undefined && !target.disabled) {
    const slot = Number(target.dataset.swap);
    draft().selected ??= {};
    draft().selected[slot] = target.value;
    save();
    target.closest('.card').outerHTML = exerciseCard(plans[state.day].exercises[slot], slot);
    const details = $('#card-' + slot + ' details');
    details.open = true;
    details.querySelector('select').focus();
  }
  if (target.id === 'import' && target.files[0]) {
    try {
      if (target.files[0].size > 12_000_000) throw new Error();
      const raw = await target.files[0].text();
      if (target.isConnected) applyBackup(raw);
    } catch { if (target.isConnected) $('#backup-note').textContent = 'Yedek okunamadı veya dosya çok büyük.'; }
    target.value = '';
  }
});

screen.addEventListener('submit', event => {
  const form = event.target;
  if (!['measure-form', 'profile-form'].includes(form.id)) return;
  event.preventDefault();
  const fields = new FormData(form);
  if (form.id === 'profile-form') {
    state.name = fields.get('name').trim().slice(0, 32);
    $('#profile-note').textContent = save() ? 'Cihaz profili kaydedildi.' : 'Profil kalıcı olarak kaydedilemedi.';
    return;
  }
  const kg = numeric(fields.get('kg'));
  const waist = numeric(fields.get('waist'));
  const valid = ['kg', 'waist'].every(key => !fields.get(key).trim() || /^\d+(?:[.,]\d+)?$/.test(fields.get(key).trim()));
  if (!valid || (kg === null && waist === null) || [kg, waist].some(value => value !== null && (value <= 0 || value > 1000))) {
    $('#measure-note').textContent = 'Geçerli bir kilo veya bel ölçüsü gir.';
    return;
  }
  state.measurements.push({ time: Date.now(), kg, waist });
  save({ checkpoint: true });
  form.reset();
  $('#measure-metric').value = kg === null ? 'waist' : 'kg';
  $('#measure-note').textContent = 'Ölçüm kaydedildi.';
  measurementsChart();
  monthReport();
});

screen.addEventListener('click', event => {
  const { target } = event;
  if (target.closest('.shortcut')) {
    event.preventDefault();
    $('#finish').scrollIntoView({ block: 'center' });
    return;
  }
  const button = target.closest('button');
  if (!button) return;
  if (button.dataset.day !== undefined) {
    state.day = Number(button.dataset.day);
    save();
    training();
    screen.querySelector('[data-day="' + state.day + '"]').focus();
    return;
  }
  if (button.dataset.copy !== undefined) {
    const slot = Number(button.dataset.copy);
    const exercise = plans[state.day].exercises[slot];
    const name = draft().selected?.[slot] ?? exercise.name;
    for (const { set, index } of indexedHistory.get(name).at(-1).entries) {
      if (index >= exercise.sets) continue;
      const active = getSet(slot + '-' + index);
      if (!active.done) {
        active.kg ||= set.kg;
        active.reps ||= set.reps;
      }
    }
    save();
    button.closest('.card').outerHTML = exerciseCard(exercise, slot);
    $('#card-' + slot + ' .copy-last').focus();
    return;
  }
  if (button.dataset.doneSet) {
    const id = button.dataset.doneSet;
    const set = getSet(id);
    set.done = !set.done;
    button.setAttribute('aria-pressed', set.done);
    button.closest('.set-row').dataset.done = set.done;
    if (set.done) setRest(Date.now() + state.restSeconds * 1000);
    else save();
    updateSwap(id.split('-')[0]);
    updateProgress();
    return;
  }
  const action = button.dataset.action;
  if (action === 'start-rest') setRest(Date.now() + state.restSeconds * 1000);
  if (action === 'older') { historyLimit += 20; history(); }
  if (action === 'export') {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ format: 'gym2027', version: 2, data: state })], {type: 'application/json'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'GYM2027-yedek-' + new Date().toISOString().slice(0, 10) + '.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
  if (action === 'restore') applyBackup(localCheckpoint());
  if (action === 'cardio') {
    const current = draft();
    current.cardio = !current.cardio;
    button.setAttribute('aria-pressed', current.cardio);
    button.textContent = current.cardio ? '✓ Tamamlandı' : 'Tamamla';
    save();
    updateProgress();
  }
  if (action === 'finish') {
    const current = draft();
    const sets = Object.fromEntries(Object.entries(current.sets).filter(([, set]) => set.done));
    const pending = Object.values(current.sets).some(set => !set.done && (set.kg || set.reps));
    if (pending && !confirm('İşaretlenmemiş setlerin girdileri taslakta kalacak. Tamamlananları kaydetmek istiyor musun?')) return;
    const session = { day: state.day, time: Date.now(), sets, cardio: current.cardio, selected: current.selected ?? {} };
    session.records = sessionRecords(bests, session);
    state.history.push(session);
    indexedHistory = exerciseHistory(state.history);
    if (pending) state.drafts[state.day] = { sets: Object.fromEntries(Object.entries(current.sets).filter(([, set]) => !set.done)), selected: session.selected, cardio: false };
    else state.drafts[state.day] = { ...emptyDraft(), selected: session.selected };
    setRest(0, { checkpoint: true, share: true });
    location.hash = 'gecmis';
  }
});

$('#extend').onclick = () => setRest(Math.max(Date.now(), state.restUntil) + 15_000);
$('#stop').onclick = () => setRest(0);
setInterval(updateTimer, 300);
document.addEventListener('visibilitychange', updateTimer);
window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
  applyTheme();
  if (location.hash === '#gelisim') { exerciseChart(); measurementsChart(); }
});
const connection = () => { $('#connection').textContent = navigator.onLine ? 'Cihazda kayıtlı' : 'Çevrimdışı'; };
window.addEventListener('online', connection);
window.addEventListener('offline', connection);
connection();
startSocial(() => state);
applyTheme();
render();
updateTimer();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(error => console.warn('Çevrimdışı kurulum başarısız', error));
}
