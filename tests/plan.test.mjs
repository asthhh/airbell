import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../js/plan.js';
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} vs ${b}`);
const flat = v => Array(25).fill(v);
const act = (o = {}) => ({ id: 'a', start: 600, minutes: 40, effort: 'moderate', ...o });
const day = { from: 480, to: 960 };
// Almaty, 25 Dec 2026, Open-Meteo forecast read on 24 Dec
const almaty = [15.3,12.1,11.9,11.4,11.6,12.8,17.7,26.6,35.2,40.2,36.8,26.8,27.2,29,31.2,34.2,50.8,51.9,56.3,57.9,54.2,49.8,45.8,39.8,32.8];

test('AQI bands use the 2024 breakpoints', () => {
  for (const [c, id] of [[9, 'good'], [9.1, 'moderate'], [35.4, 'moderate'], [35.5, 'sensitive'], [55.5, 'unhealthy'], [125.5, 'very'], [225.5, 'hazard']])
    assert.equal(P.band(c).id, id);
});
test('interpolation hits hourly values and midpoints', () => {
  near(P.airAt(almaty, 540), 40.2); near(P.airAt(almaty, 570), (40.2 + 36.8) / 2);
});
test('mean over one hour equals the trapezoid value', () => near(P.meanAir(almaty, 540, 60), (40.2 + 36.8) / 2, 1e-6));
test('dose = concentration x breathing rate x time', () => near(P.dose(flat(50), act(), '6-10'), 50 * 0.022 * 40));
test('inside keeps 72% of the outdoor dose', () =>
  near(P.dose(flat(50), act({ inside: true }), '6-10') / P.dose(flat(50), act(), '6-10'), 0.72));
test('advice follows duration and effort', () => {
  const lv = (c, o) => P.advice(flat(c), act(o)).level;
  assert.equal(lv(8), 'go'); assert.equal(lv(20, { effort: 'high' }), 'go');
  assert.equal(lv(45), 'care'); assert.equal(lv(45, { effort: 'high' }), 'change');
  assert.equal(lv(45, { minutes: 90 }), 'change'); assert.equal(lv(45, { minutes: 90, effort: 'light' }), 'care');
  assert.equal(lv(60, { effort: 'light' }), 'stop');
});
test('cleanest start avoids other activities and school hours', () => {
  const s = P.cleanestStart(almaty, act({ minutes: 60 }), [], day);
  for (let t = day.from; t + 60 <= day.to; t += 5) assert.ok(P.meanAir(almaty, t, 60) >= s.c - 1e-9);
  const o = P.cleanestStart(almaty, act({ minutes: 60 }), [{ start: 640, minutes: 80 }], day);
  assert.ok(o.start >= 720 || o.start + 60 <= 640);
});
test('replan never raises the total, keeps locked items, makes no overlaps', () => {
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let k = 0; k < 200; k++) {
    const air = Array.from({ length: 25 }, () => 5 + 150 * rnd());
    const list = [0, 1, 2, 3].map(i => act({ id: 'x' + i, start: 480 + i * 115, minutes: 20 + 5 * Math.floor(rnd() * 12),
      effort: ['light', 'moderate', 'high'][Math.floor(rnd() * 3)], locked: rnd() < 0.3 }));
    const out = P.replan(air, list, '6-10', day);
    const sum = l => l.reduce((t, a) => t + P.dose(air, a, '6-10'), 0);
    assert.ok(sum(out) <= sum(list) + 1e-9);
    out.forEach((a, i) => { assert.equal(a.id, list[i].id); if (list[i].locked) assert.equal(a.start, list[i].start);
      assert.ok(a.start >= day.from && a.start + a.minutes <= day.to); });
    const s = [...out].sort((a, b) => a.start - b.start);
    for (let i = 1; i < s.length; i++) assert.ok(s[i].start >= s[i - 1].start + s[i - 1].minutes);
  }
});
test('sensor correction matches the reading and is limited', () => {
  const r = P.correct(almaty, 540, 80.4); near(r.k, 2); near(P.airAt(r.air, 540), 80.4);
  assert.equal(P.correct(almaty, 540, 9999).k, 5); assert.equal(P.correct(almaty, 540, 0).k, 1);
});
