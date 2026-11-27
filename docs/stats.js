import { catalog, setName } from './catalog.js';
import { numeric } from './data.js';

export const date = new Intl.DateTimeFormat('tr-TR', { dateStyle: 'medium' });
export const number = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 });
export const weight = set => numeric(set.kg);
export const repetitions = set => numeric(set.reps);
export const volume = set => (weight(set) ?? 0) * (repetitions(set) ?? 0);
export const escape = value => String(value).replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);

export function moveDays(time, days) {
  const local = new Date(time);
  local.setDate(local.getDate() + days);
  return local.getTime();
}

export function weekStart(time) {
  const local = new Date(time);
  local.setHours(0, 0, 0, 0);
  return moveDays(local.getTime(), -((local.getDay() + 6) % 7));
}

export function summarize(sessions) {
  const result = { workouts: sessions.length, sets: 0, volume: 0, groups: {}, records: 0 };
  for (const session of sessions) {
    result.records += session.records?.length ?? 0;
    for (const [id, set] of Object.entries(session.sets)) {
      const group = catalog[setName(session, id)].group;
      result.sets++;
      result.groups[group] = (result.groups[group] ?? 0) + 1;
      result.volume += volume(set);
    }
  }
  return result;
}

export function streak(history, now = Date.now()) {
  const weeks = new Set(history.map(session => weekStart(session.time)));
  const current = weekStart(now);
  let cursor = weeks.has(current) ? current : moveDays(current, -7);
  let count = 0;
  while (weeks.has(cursor)) {
    count++;
    cursor = moveDays(cursor, -7);
  }
  return count;
}

export function exerciseHistory(history) {
  const byName = new Map();
  for (const session of history) {
    const perSession = new Map();
    for (const [id, set] of Object.entries(session.sets)) {
      const name = setName(session, id);
      if (!perSession.has(name)) perSession.set(name, []);
      perSession.get(name).push({ set, index: Number(id.split('-')[1]) });
    }
    for (const [name, entries] of perSession) {
      if (!byName.has(name)) byName.set(name, []);
      byName.get(name).push({ time: session.time, entries });
    }
  }
  return byName;
}

export function recommendation(history, sets, target) {
  const last = history?.slice(-2);
  if (last?.length !== 2) return null;
  const upper = Number(target.split(/[–-]/).at(-1));
  const values = last.flatMap(session => [...new Map(session.entries.filter(({ index }) => index < sets).map(({ index, set }) => [index, set])).values()]);
  if (values.length !== sets * 2) return null;
  const load = weight(values[0]);
  if (!load ||
    !values.every(set => weight(set) === load && repetitions(set) >= upper)) return null;
  return { from: load, to: Math.round(load * 1.025 * 100) / 100 };
}

export function sessionRecords(bests, session) {
  const results = new Map();
  for (const [id, set] of Object.entries(session.sets)) {
    const name = setName(session, id);
    const load = weight(set);
    if (repetitions(set) > 0 && load > (bests.get(name) ?? 0)) {
      results.set(name, load);
      bests.set(name, load);
    }
  }
  return [...results].map(([name, kg]) => ({ name, kg }));
}

export function backfillRecords(history) {
  const bests = new Map();
  for (const session of history) session.records = sessionRecords(bests, session);
  return bests;
}

export function chart(output, input, unit, label) {
  const points = input.filter(point => Number.isFinite(point.value)).slice(-12);
  if (!points.length) {
    output.innerHTML = '<p class="empty">Grafik için henüz kayıt yok.</p>';
    return;
  }
  output.innerHTML = `<canvas width="720" height="240" role="img" aria-label="${escape(label)}"></canvas>
    <div class="chart-range"><small>${date.format(points[0].time)}</small><small>${date.format(points.at(-1).time)}</small></div>
    <details><summary>Grafik değerleri</summary><dl class="chart-values">${points.map(point =>
      `<dt>${date.format(point.time)}</dt><dd>${number.format(point.value)} ${escape(unit)}</dd>`).join('')}</dl></details>`;
  const canvas = output.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const colors = getComputedStyle(canvas);
  const low = Math.min(...points.map(point => point.value));
  const high = Math.max(...points.map(point => point.value));
  const y = value => high === low ? 118 : 202 - (value - low) / (high - low) * 166;
  const duration = points.at(-1).time - points[0].time;
  const x = point => duration ? 118 + (point.time - points[0].time) / duration * 580 : 405;
  ctx.font = '24px system-ui';
  ctx.fillStyle = colors.getPropertyValue('--muted').trim();
  ctx.strokeStyle = colors.getPropertyValue('--line').trim();
  for (const tick of high === low ? [low] : [low, (low + high) / 2, high]) {
    ctx.fillText(number.format(tick), 0, y(tick) + 8, 106);
    ctx.beginPath();
    ctx.moveTo(118, y(tick));
    ctx.lineTo(698, y(tick));
    ctx.stroke();
  }
  ctx.strokeStyle = ctx.fillStyle = colors.getPropertyValue('--chart').trim();
  ctx.lineWidth = 4;
  ctx.beginPath();
  points.forEach((point, index) => index ? ctx.lineTo(x(point), y(point.value)) : ctx.moveTo(x(point), y(point.value)));
  ctx.stroke();
  for (const point of points) {
    ctx.beginPath();
    ctx.arc(x(point), y(point.value), 7, 0, Math.PI * 2);
    ctx.fill();
  }
}
