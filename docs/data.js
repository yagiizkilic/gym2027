import { plans } from './plans.js';
import { choices } from './catalog.js';

export const storageKey = 'gym2027-pwa-v2';
export const legacyKey = 'gym2027-pwa-v1';
export const checkpointKey = 'gym2027-pwa-v2-checkpoint';
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
export const initial = () => ({ day: 0, drafts: {}, history: [], measurements: [], restUntil: 0, restSeconds: 90, theme: 'system', name: '', revision: 0 });
const validTime = value => Number.isFinite(value) && value > 0 && value <= 8.64e15;
const quantity = (value, decimal) => typeof value === 'string' && (decimal ? /^\d*(?:[,.]\d*)?$/ : /^\d*$/).test(value) && value.length <= (decimal ? 8 : 4);
export const numeric = value => /\d/.test(String(value)) && Number.isFinite(Number(String(value).replace(',', '.'))) ? Number(String(value).replace(',', '.')) : null;

function validSession(session, day, draft = false) {
  if (!object(session) || !object(session.sets) || typeof session.cardio !== 'boolean' || !plans[day]) return false;
  if (!draft && !validTime(session.time)) return false;
  if (session.selected !== undefined && (!object(session.selected) || !Object.entries(session.selected).every(([slot, name]) =>
    /^\d$/.test(slot) && plans[day].exercises[slot] && choices(day, Number(slot)).includes(name)))) return false;
  return Object.entries(session.sets).every(([id, set]) => {
    if (!/^\d-\d$/.test(id)) return false;
    const [slot, index] = id.split('-').map(Number);
    return plans[day].exercises[slot]?.sets > index && object(set) && quantity(set.kg, true) && quantity(set.reps, false) && typeof set.done === 'boolean' && (draft || set.done);
  });
}

export function parseData(serialized) {
  const payload = JSON.parse(serialized);
  const value = payload?.format === 'gym2027' ? payload.data : payload;
  if (!object(value) || !Number.isInteger(value.day) || !plans[value.day] || !object(value.drafts) ||
    !Object.entries(value.drafts).every(([day, session]) => /^[0-3]$/.test(day) && validSession(session, Number(day), true)) ||
    !Array.isArray(value.history) || !value.history.every(session => Number.isInteger(session?.day) && validSession(session, session.day))) {
    throw new Error('Yedek dosyasının biçimi geçersiz.');
  }
  const measurements = value.measurements ?? [];
  if (!Array.isArray(measurements) || !measurements.every(entry => object(entry) && validTime(entry.time) &&
    ['kg', 'waist'].every(key => entry[key] === null || (Number.isFinite(entry[key]) && entry[key] > 0 && entry[key] <= 1000)))) {
    throw new Error('Yedekte geçersiz ölçüm var.');
  }
  const clean = session => ({
    sets: Object.fromEntries(Object.entries(session.sets).map(([id, set]) => [id, { kg: set.kg, reps: set.reps, done: set.done }])),
    selected: session.selected ?? {}, cardio: session.cardio,
  });
  const history = value.history.map(session => ({ ...clean(session), day: session.day, time: session.time }));
  return {
    ...initial(), day: value.day,
    drafts: Object.fromEntries(Object.entries(value.drafts).map(([day, session]) => [day, clean(session)])),
    history: history.sort((a, b) => a.time - b.time), measurements,
    restUntil: validTime(value.restUntil) ? value.restUntil : 0,
    restSeconds: [60, 90, 120, 180].includes(value.restSeconds) ? value.restSeconds : 90,
    theme: ['light', 'dark', 'system'].includes(value.theme) ? value.theme : 'system',
    name: typeof value.name === 'string' ? value.name.slice(0, 32) : '',
    revision: Number.isSafeInteger(value.revision) ? value.revision : 0,
  };
}

export function mergeData(current, imported) {
  const history = new Map();
  for (const session of [...current.history, ...imported.history]) {
    const fingerprint = JSON.stringify([session.time, session.day, session.cardio, Object.entries(session.selected ?? {}).sort(),
      Object.entries(session.sets).sort().map(([id, set]) => [id, set.kg, set.reps, set.done])]);
    history.set(fingerprint, session);
  }
  const measurements = new Map([...current.measurements, ...imported.measurements].map(entry =>
    [JSON.stringify([entry.time, entry.kg, entry.waist]), entry]));
  const drafts = { ...current.drafts };
  for (const [day, incoming] of Object.entries(imported.drafts)) {
    const active = drafts[day];
    if (!active) {
      drafts[day] = incoming;
      continue;
    }
    const selected = { ...active.selected };
    const sets = { ...active.sets };
    for (const [slot, name] of Object.entries(incoming.selected ?? {})) {
      if (!selected[slot] && !Object.keys(sets).some(id => id.startsWith(slot + '-'))) selected[slot] = name;
    }
    for (const [id, set] of Object.entries(incoming.sets)) {
      const slot = id.split('-')[0];
      const original = plans[day].exercises[slot].name;
      const own = selected[slot] || original;
      const other = incoming.selected?.[slot] || original;
      const activeSlot = Object.keys(active.sets).some(key => key.startsWith(slot + '-'));
      if ((activeSlot && own !== other) || sets[id]) continue;
      if (other !== original) selected[slot] = other;
      else delete selected[slot];
      sets[id] = set;
    }
    drafts[day] = { sets, selected, cardio: active.cardio || incoming.cardio };
  }
  return { ...current, drafts, history: [...history.values()].sort((a, b) => a.time - b.time),
    measurements: [...measurements.values()].sort((a, b) => a.time - b.time) };
}
