// Airbell: pure planning logic. No DOM, no network, so tests/plan.test.mjs can check it.

// US EPA Air Quality Index breakpoints for PM2.5 (µg/m³), in force since 6 May 2024.
export const BANDS = [
  { id: 'good', max: 9.0, name: 'Good' },
  { id: 'moderate', max: 35.4, name: 'Moderate' },
  { id: 'sensitive', max: 55.4, name: 'Unhealthy for sensitive groups' },
  { id: 'unhealthy', max: 125.4, name: 'Unhealthy' },
  { id: 'very', max: 225.4, name: 'Very unhealthy' },
  { id: 'hazard', max: Infinity, name: 'Hazardous' },
];
export function band(c) {
  const t = Math.round(c * 10) / 10;
  return BANDS.find(b => t <= b.max);
}

// Mean short-term inhalation rates, m³ per minute: EPA Exposure Factors Handbook (2011), Table 6-2.
export const AGES = {
  '3-5': { label: '3–5 years', light: 0.011, moderate: 0.021, high: 0.037 },
  '6-10': { label: '6–10 years', light: 0.011, moderate: 0.022, high: 0.042 },
  '11-15': { label: '11–15 years', light: 0.013, moderate: 0.025, high: 0.049 },
  '16-20': { label: '16–20 years', light: 0.012, moderate: 0.026, high: 0.049 },
};

// Share of outdoor fine particles found inside: mean of 136 US classrooms, SD 0.14 (Gaffin et al., 2016).
export const INDOOR_SHARE = 0.72;

// Linear interpolation between hourly values. air[h] is the value at h:00; minute counts from midnight.
export function airAt(air, minute) {
  const h = Math.min(Math.max(minute / 60, 0), air.length - 1);
  const i = Math.floor(h), f = h - i;
  return i + 1 < air.length ? air[i] * (1 - f) + air[i + 1] * f : air[i];
}

// Mean concentration over an activity: midpoint rule, one step per minute.
export function meanAir(air, start, minutes) {
  let s = 0;
  for (let m = 0; m < minutes; m++) s += airAt(air, start + m + 0.5);
  return s / minutes;
}

// PM2.5 breathed in by one child, µg.
export function dose(air, a, age) {
  const share = a.inside ? INDOOR_SHARE : 1;
  return meanAir(air, a.start, a.minutes) * share * AGES[age][a.effort] * a.minutes;
}

// Advice for outdoor activities: Washington State Department of Health,
// guide 334-332 (May 2026), columns "15 min to 1 hour" and "1 to 4 hours".
export function advice(air, a) {
  const c = meanAir(air, a.start, a.minutes), b = band(c).id;
  if (a.inside) return { level: 'inside', c, text: 'Inside. Keep windows closed and run an air cleaner if you have one.' };
  if (b === 'good') return { level: 'go', c, text: 'Go outside.' };
  if (b === 'moderate') return { level: 'go', c, text: 'Go outside. Children with asthma or other health conditions may stay in.' };
  if (b === 'sensitive') {
    if (a.minutes <= 60) {
      return a.effort === 'high'
        ? { level: 'change', c, text: 'Slow it down: nothing harder than moderate effort.' }
        : { level: 'care', c, text: 'Go outside, but nothing harder than moderate effort.' };
    }
    return a.effort === 'light'
      ? { level: 'care', c, text: 'Go outside, light effort only.' }
      : { level: 'change', c, text: 'Too long at this effort. Light effort only, or one hour at most.' };
  }
  return { level: 'stop', c, text: 'Do not hold it outside at this time.' };
}

const overlaps = (s, m, others) => others.some(o => s < o.start + o.minutes && o.start < s + m);

// Cleanest start for one activity inside the school day, not touching the others. 5-minute grid.
export function cleanestStart(air, a, others, day) {
  let best = null;
  for (let s = day.from; s + a.minutes <= day.to; s += 5) {
    if (overlaps(s, a.minutes, others)) continue;
    const c = meanAir(air, s, a.minutes);
    if (!best || c < best.c - 1e-9) best = { start: s, c };
  }
  return best;
}

function* permutations(a) {
  if (a.length < 2) { yield a; return; }
  for (let i = 0; i < a.length; i++) {
    for (const r of permutations([...a.slice(0, i), ...a.slice(i + 1)])) yield [a[i], ...r];
  }
}

// Move every unlocked outdoor activity to cleaner air. Tries every placing order for up to 6 activities
// and keeps the plan with the lowest total dose. Never returns a plan worse than the one it was given.
export function replan(air, list, age, day) {
  const total = l => l.reduce((t, a) => t + dose(air, a, age), 0);
  const free = list.filter(a => !a.locked && !a.inside);
  const fixed = list.filter(a => a.locked || a.inside);
  let best = list, bestDose = total(list);
  const orders = free.length <= 6 ? permutations(free)
    : [[...free].sort((x, y) => dose(air, y, age) - dose(air, x, age))];
  for (const order of orders) {
    const placed = [...fixed];
    let ok = true;
    for (const a of order) {
      const s = cleanestStart(air, a, placed, day);
      if (!s) { ok = false; break; }
      placed.push({ ...a, start: s.start });
    }
    if (!ok) continue;
    const d = total(placed);
    if (d < bestDose - 1e-9) { bestDose = d; best = placed; }
  }
  return list.map(a => best.find(b => b.id === a.id));
}

// Local sensor correction: scale the whole forecast so it matches what the school measures now.
export function correct(air, minuteNow, reading) {
  const f = airAt(air, minuteNow);
  if (!(reading > 0) || !(f > 0)) return { air, k: 1 };
  const k = Math.min(Math.max(reading / f, 0.2), 5);
  return { air: air.map(v => v * k), k };
}

export const hhmm = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export const toMin = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
