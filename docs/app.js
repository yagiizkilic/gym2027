import { plans } from './plans.js';

const key = 'gym2027-pwa-v1';
const $ = (selector) => document.querySelector(selector);
const screen = $('#screen');
const letters = 'ABCD';
const date = new Intl.DateTimeFormat('tr-TR', { dateStyle: 'medium', timeStyle: 'short' });
const number = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 });
const exerciseNames = [...new Set(plans.flatMap(plan => plan.exercises.map(exercise => exercise.name)))];
const escape = (value) => String(value).replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);

let state = { day: 0, drafts: {}, history: [], restUntil: 0 };
try {
  const saved = JSON.parse(localStorage.getItem(key));
  if (saved) state = saved;
} catch {
  $('#storage-alert').hidden = false;
}

function save() {
  try {
    localStorage.setItem(key, JSON.stringify(state));
    $('#storage-alert').hidden = true;
  } catch {
    $('#storage-alert').hidden = false;
  }
}

function getDraft() {
  return state.drafts[state.day] ??= { sets: {}, cardio: false };
}

function getSet(id) {
  return getDraft().sets[id] ??= { kg: '', reps: '', done: false };
}

function updateProgress() {
  const completed = Object.values(getDraft().sets).filter(set => set.done).length;
  const progress = $('#progress');
  progress.value = completed;
  $('#progress-label').textContent = completed + ' / ' + progress.max + ' set';
  $('#finish').disabled = completed === 0 && !getDraft().cardio;
}

function training() {
  const plan = plans[state.day];
  const total = plan.exercises.reduce((sum, exercise) => sum + exercise.sets, 0);
  const draft = getDraft();
  screen.innerHTML = `
    <section class="hero">
      <div class="eyebrow">Antrenman ${letters[state.day]}</div>
      <h1>${escape(plan.title)}</h1>
      <div class="progress-label"><small>${plan.exercises.length} hareket · ${plan.cardio} dk kardiyo</small><strong id="progress-label"></strong></div>
      <progress id="progress" max="${total}" aria-label="Tamamlanan setler"></progress>
    </section>
    <div class="days" role="group" aria-label="Antrenman günü">${plans.map((_, index) =>
      `<button data-day="${index}" aria-pressed="${index === state.day}">${letters[index]}</button>`).join('')}
    </div>
    <div class="toolbar"><h2>Hareketler</h2><button data-action="start-rest">90 sn dinlen</button></div>
    ${plan.exercises.map((exercise, exerciseIndex) => `
      <section class="card" aria-labelledby="exercise-${exerciseIndex}">
        <h3 id="exercise-${exerciseIndex}">${escape(exercise.name)}</h3><p class="target">${exercise.sets} × ${escape(exercise.reps)} tekrar</p>
        <div class="set-row set-head" aria-hidden="true"><span>Set</span><span>Kg</span><span>Tekrar</span><span>Bitti</span></div>
        ${Array.from({ length: exercise.sets }, (_, index) => {
          const id = exerciseIndex + '-' + index;
          const set = draft.sets[id] ?? {};
          const label = escape(exercise.name) + ', set ' + (index + 1);
          return `<div class="set-row" data-done="${!!set.done}">
            <span class="set-head">${index + 1}</span>
            <input aria-label="${label}, kilo" data-set="${id}" data-field="kg" inputmode="decimal" maxlength="8" placeholder="—" value="${escape(set.kg ?? '')}">
            <input aria-label="${label}, tekrar" data-set="${id}" data-field="reps" inputmode="numeric" maxlength="4" placeholder="—" value="${escape(set.reps ?? '')}">
            <button class="done" data-done-set="${id}" aria-label="${label}, tamamlandı" aria-pressed="${!!set.done}">✓</button>
          </div>`;
        }).join('')}
      </section>`).join('')}
    <section class="card row-head"><h2>Kardiyo <small>· ${plan.cardio} dk</small></h2>
      <button data-action="cardio" aria-pressed="${draft.cardio}">${draft.cardio ? '✓ Tamamlandı' : 'Tamamla'}</button>
    </section>
    <button class="primary finish" id="finish" data-action="finish">Antrenmanı kaydet</button>
  `;
  updateProgress();
}

function history() {
  screen.innerHTML = '<h1>Geçmiş</h1>' + (state.history.length ? state.history.slice().reverse().map(session => {
    const plan = plans[session.day];
    return `<details class="card">
      <summary><strong>${letters[session.day]} · ${escape(plan.title)}</strong><br>
      <small>${date.format(session.time)} · ${Object.keys(session.sets).length} set${session.cardio ? ' · Kardiyo' : ''}</small></summary>
      <ul class="history-list">${Object.entries(session.sets).map(([id, set]) => {
        const [exercise, index] = id.split('-').map(Number);
        return `<li>${escape(plan.exercises[exercise].name)} · Set ${index + 1} · ${escape(set.kg || '—')} kg × ${escape(set.reps || '—')} tekrar</li>`;
      }).join('')}${session.cardio ? `<li>Kardiyo · ${plan.cardio} dk</li>` : ''}</ul>
    </details>`;
  }).join('') : '<p class="card muted">Kaydedilen antrenmanlar burada görünür.</p>');
}

function numeric(value) {
  return Number(value.replace(',', '.'));
}

function series(metric, exerciseName) {
  return state.history.flatMap(session => {
    const values = Object.entries(session.sets).filter(([id]) =>
      plans[session.day].exercises[Number(id.split('-')[0])].name === exerciseName)
      .map(([, set]) => set);
    if (metric === 'weight') {
      const weights = values.filter(set => /[0-9]/.test(set.kg)).map(set => numeric(set.kg));
      return weights.length ? [{ time: session.time, value: Math.max(...weights) }] : [];
    }
    const measured = values.filter(set => /[0-9]/.test(set.kg) && set.reps !== '');
    return measured.length ? [{ time: session.time, value: measured.reduce((sum, set) =>
      sum + numeric(set.kg) * numeric(set.reps), 0) }] : [];
  });
}

function drawChart() {
  const metric = $('#metric').value;
  const exercise = $('#exercise').value;
  const points = series(metric, exercise).slice(-12);
  const unit = metric === 'weight' ? 'kg' : 'kg × tekrar';
  const output = $('#chart-output');
  if (!points.length) {
    output.innerHTML = '<p class="muted">Bu hareket için ölçüm içeren bir set kaydettiğinde grafik oluşur.</p>';
    return;
  }
  output.innerHTML = `<canvas width="600" height="250" role="img" aria-label="Son ${points.length} ölçümün gelişim grafiği"></canvas>
    <details><summary>Ölçümleri göster</summary><dl class="chart-values">${points.map(point =>
      `<dt>${date.format(point.time)}</dt><dd>${number.format(point.value)} ${unit}</dd>`).join('')}</dl></details>`;
  const canvas = output.querySelector('canvas');
  const context = canvas.getContext('2d');
  const low = Math.min(...points.map(point => point.value));
  const high = Math.max(...points.map(point => point.value));
  const y = (value) => high === low ? 120 : 215 - (value - low) / (high - low) * 175;
  const start = points[0].time;
  const duration = points.at(-1).time - start;
  const x = (point) => duration ? 100 + (point.time - start) / duration * 478 : 339;
  context.font = '20px sans-serif';
  context.fillStyle = '#a8afa6';
  context.strokeStyle = '#343834';
  const ticks = high === low ? [low] : [low, (low + high) / 2, high];
  for (const tick of ticks) {
    context.fillText(number.format(tick), 0, y(tick) + 6, 91);
    context.beginPath();
    context.moveTo(100, y(tick));
    context.lineTo(578, y(tick));
    context.stroke();
  }
  context.strokeStyle = context.fillStyle = '#cdf873';
  context.lineWidth = 4;
  context.beginPath();
  points.forEach((point, index) => index ? context.lineTo(x(point), y(point.value)) : context.moveTo(x(point), y(point.value)));
  context.stroke();
  for (const point of points) {
    context.beginPath();
    context.arc(x(point), y(point.value), 6, 0, Math.PI * 2);
    context.fill();
  }
}

function progress() {
  const latest = state.history.at(-1);
  const latestSet = latest && Object.keys(latest.sets)[0];
  const defaultExercise = latestSet && plans[latest.day].exercises[Number(latestSet.split('-')[0])].name;
  screen.innerHTML = `<h1>Gelişim</h1><section class="card">
    <label for="exercise">Hareket</label><select id="exercise">${exerciseNames.map(name =>
      `<option${name === defaultExercise ? ' selected' : ''}>${escape(name)}</option>`).join('')}</select>
    <label for="metric">Ölçüm</label><select id="metric"><option value="weight">En yüksek ağırlık (kg)</option><option value="volume">Set hacmi toplamı (kg × tekrar)</option></select>
    <div id="chart-output"></div></section>`;
  drawChart();
}

function render() {
  const route = location.hash === '#gecmis' || location.hash === '#gelisim' ? location.hash : '#antrenman';
  for (const link of document.querySelectorAll('nav a')) {
    if (link.hash === route) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  ({ '#antrenman': training, '#gecmis': history, '#gelisim': progress })[route]();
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
  remaining.textContent = seconds ? Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0') : 'Süre doldu';
}

function setRest(until) {
  state.restUntil = until;
  $('#timer-alert').textContent = '';
  save();
  updateTimer();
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
});

screen.addEventListener('change', ({ target }) => {
  if (target.matches('#exercise, #metric')) drawChart();
});

screen.addEventListener('click', ({ target }) => {
  const button = target.closest('button');
  if (!button) return;
  if (button.dataset.day !== undefined) {
    state.day = Number(button.dataset.day);
    save();
    training();
    screen.querySelector('[data-day="' + state.day + '"]').focus();
    return;
  }
  if (button.dataset.doneSet) {
    const set = getSet(button.dataset.doneSet);
    set.done = !set.done;
    button.setAttribute('aria-pressed', set.done);
    button.closest('.set-row').dataset.done = set.done;
    if (set.done) setRest(Date.now() + 90_000);
    else save();
    updateProgress();
    return;
  }
  if (button.dataset.action === 'start-rest') setRest(Date.now() + 90_000);
  if (button.dataset.action === 'cardio') {
    const draft = getDraft();
    draft.cardio = !draft.cardio;
    button.setAttribute('aria-pressed', draft.cardio);
    button.textContent = draft.cardio ? '✓ Tamamlandı' : 'Tamamla';
    save();
    updateProgress();
  }
  if (button.dataset.action === 'finish') {
    const draft = getDraft();
    const sets = Object.fromEntries(Object.entries(draft.sets).filter(([, set]) => set.done));
    const hasUnfinished = Object.keys(sets).length < Number($('#progress').max) || !draft.cardio;
    if (hasUnfinished && !confirm('Tamamlanan setler ve kardiyo kaydedilecek. Bu antrenmanı bitirmek istiyor musun?')) return;
    state.history.push({ day: state.day, time: Date.now(), sets, cardio: draft.cardio });
    delete state.drafts[state.day];
    setRest(0);
    location.hash = 'gecmis';
  }
});

$('#extend').onclick = () => setRest(Math.max(Date.now(), state.restUntil) + 15_000);
$('#stop').onclick = () => setRest(0);
setInterval(updateTimer, 250);
document.addEventListener('visibilitychange', updateTimer);
window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });

const connection = () => { $('#connection').textContent = navigator.onLine ? 'Cihazda saklanır' : 'Çevrimdışı'; };
window.addEventListener('online', connection);
window.addEventListener('offline', connection);
connection();
render();
updateTimer();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(error => console.warn('Çevrimdışı kurulum başarısız', error));
}
