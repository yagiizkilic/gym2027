import assert from 'node:assert/strict';
import test from 'node:test';
import { plans } from '../docs/plans.js';
import { catalog, choices, setName } from '../docs/catalog.js';
import { initial, mergeData, parseData } from '../docs/data.js';
import { backfillRecords, exerciseHistory, moveDays, recommendation, streak, summarize, weekStart } from '../docs/stats.js';

const first = new Date(2026, 10, 16, 12).getTime();
const sample = (time, load = '52,5', reps = '10') => ({
  day: 0, time, cardio: false, sets: Object.fromEntries([0, 1, 2].map(index => ['0-' + index, { kg: load, reps, done: true }])),
});
const detailed = (time, load) => ({ ...sample(time, load), selected: { 0: 'Dumbbell Bench Press' } });
const parsed = value => parseData(JSON.stringify(value));

test('original program and every alternative have a technique description', () => {
  assert.deepEqual(plans.map(plan => plan.exercises.reduce((count, exercise) => count + exercise.sets, 0)), [20, 21, 21, 23]);
  for (const [day, plan] of plans.entries()) for (const [index, exercise] of plan.exercises.entries()) {
    const names = choices(day, index);
    assert.equal(names[0], exercise.name);
    assert.ok(names.every(name => catalog[name].guide && catalog[name].group === catalog[exercise.name].group));
  }
});

test('V1 history, completed sets, active draft, and decimal inputs migrate intact', () => {
  const session = sample(first);
  const legacy = { day: 1, restUntil: first, history: [session], drafts: { 1: { cardio: false, sets: { '0-0': { kg: '63,5', reps: '', done: false } } } } };
  const state = parsed(legacy);
  assert.equal(state.day, 1);
  assert.equal(state.restUntil, first);
  assert.deepEqual(state.history[0], { ...session, selected: {} });
  assert.deepEqual(state.drafts[1].sets, legacy.drafts[1].sets);
  assert.equal(state.measurements.length, 0);
  assert.equal(state.restSeconds, 90);
});

test('backup merging is additive, repeatable and preserves local draft edits', () => {
  const a = { ...initial(), history: [sample(first)], drafts: { 0: { cardio: false, sets: { '0-0': { kg: '55', reps: '8', done: false } } } } };
  const b = { ...initial(), history: [sample(first), detailed(moveDays(first, 1), '60')],
    drafts: { 0: { cardio: false, selected: { 0: 'Dumbbell Bench Press' }, sets: { '0-0': { kg: '40', reps: '8', done: false } } } },
    measurements: [{ time: first, kg: 75, waist: null }] };
  const merged = mergeData(parsed(a), parsed(b));
  assert.equal(merged.history.length, 2);
  assert.equal(merged.drafts[0].sets['0-0'].kg, '55');
  assert.equal(setName(merged.history[1], '0-0'), 'Dumbbell Bench Press');
  assert.deepEqual(mergeData(merged, parsed(b)), merged);
  assert.throws(() => parsed({ ...initial(), history: [{ ...sample(first), selected: { 0: 'invalid' } }] }), /geçersiz/);
  assert.throws(() => parsed({ ...initial(), measurements: [{ time: first, kg: '<img>', waist: null }] }), /geçersiz/);
});

test('overload, record detection, group volume, and week streak use recorded sessions', () => {
  const second = moveDays(first, 2);
  const third = moveDays(first, 7);
  const history = [sample(first), sample(second), detailed(third, '45')];
  const series = exerciseHistory(history);
  assert.deepEqual(recommendation(series.get('Smith Incline Bench Press'), 3, '6–10'), { from: 52.5, to: 53.81 });
  assert.equal(recommendation(series.get('Smith Incline Bench Press'), 3, '8–12'), null);
  assert.equal(recommendation(series.get('Dumbbell Bench Press'), 3, '6–10'), null);
  backfillRecords(history);
  assert.deepEqual(history.map(entry => entry.records.length), [1, 0, 1]);
  assert.equal(summarize(history).volume, 4500);
  assert.equal(summarize(history).groups['Göğüs'], 9);
  assert.equal(streak(history, moveDays(weekStart(third), 2)), 2);
  assert.equal(streak(history, moveDays(weekStart(third), 14)), 0);
});
