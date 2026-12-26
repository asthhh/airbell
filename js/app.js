import * as P from './plan.js';
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const PX = 76 / 60;

// Real Open-Meteo forecast for Almaty, read on 24 Dec 2026. Shown, and labelled, only when the live one can't load.
const SAMPLE = { days: ['2026-12-25'], air: [[15.3, 12.1, 11.9, 11.4, 11.6, 12.8, 17.7, 26.6, 35.2, 40.2, 36.8, 26.8, 27.2, 29, 31.2, 34.2, 50.8, 51.9, 56.3, 57.9, 54.2, 49.8, 45.8, 39.8, 32.8]] };

const START = () => [
  { id: 1, name: 'PE lesson', start: 540, minutes: 45, effort: 'high' },
  { id: 2, name: 'Morning recess', start: 620, minutes: 20, effort: 'moderate' },
  { id: 3, name: 'Nature walk', start: 840, minutes: 60, effort: 'moderate' },
];
const KEY = 'airbell-1';
let S = { city: { name: 'Almaty', lat: 43.2389, lon: 76.8897 }, age: '6-10', from: 480, to: 960, list: START(), base: null };
try { const o = JSON.parse(localStorage.getItem(KEY)); if (o && o.list) S = { ...S, ...o }; } catch { /* no storage: start fresh */ }
S.base ||= S.list.map(a => ({ ...a }));
let feed = null, dayI = 0, sel = null, reading = 0, lang = 'en', k = 1, cityAsked = 0;

const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* fine without */ } };
const day = () => ({ from: S.from, to: S.to });
const air = () => { const r = reading && !feed.sample ? P.correct(feed.air[0], feed.now, reading) : { k: 1 }; k = r.k; return feed.air[dayI].map(v => v * k); };
const sum = (l, A) => l.reduce((t, a) => t + P.dose(A, a, S.age), 0);
const num = v => v < 10 ? v.toFixed(1) : String(Math.round(v));

async function load() {
  const ask = ++cityAsked, { name, lat, lon } = S.city;
  try {
    const r = await fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&hourly=pm2_5&timezone=auto&forecast_days=4`);
    if (!r.ok) throw new Error(r.status);
    const j = await r.json(), v = j.hourly.pm2_5, days = [], rows = [];
    for (let d = 0; d < 3; d++) {
      const row = v.slice(d * 24, d * 24 + 25);
      if (row.length === 25 && row.every(x => x != null)) { days.push(j.hourly.time[d * 24].slice(0, 10)); rows.push(row); }
    }
    if (!rows.length) throw new Error('no data');
    if (ask !== cityAsked) return;
    const now = new Date(Date.now() + j.utc_offset_seconds * 1000);
    feed = { days, air: rows, now: now.getUTCHours() * 60 + now.getUTCMinutes(), sample: false };
    if (feed.now > S.to - 60 && days.length > 1) dayI = 1; else dayI = 0;
    $('place-msg').textContent = '';
  } catch {
    if (ask !== cityAsked) return;
    feed = { ...SAMPLE, now: 0, sample: true }; dayI = 0;
    $('place-msg').textContent = `The live forecast for ${name} did not load. This is a saved example: Almaty, 25 December 2026. Check the connection, then press Show air.`;
  }
  render();
}

function dayName(iso, i) {
  if (feed.sample) return '25 Dec (example)';
  if (i === 0) return 'Today'; if (i === 1) return 'Tomorrow';
  return new Date(iso + 'T12:00:00Z').toLocaleDateString('en', { weekday: 'long', timeZone: 'UTC' });
}

function render() {
  if (!feed) return;
  const A = air(), city = feed.sample ? 'Almaty' : S.city.name;
  $('city').value = S.city.name; $('from').value = P.hhmm(S.from); $('to').value = P.hhmm(S.to); $('age').value = S.age;
  $('days').innerHTML = feed.days.map((d, i) => `<button type="button" data-d="${i}" aria-pressed="${i === dayI}">${dayName(d, i)}</button>`).join('');

  // headline: cleanest and dirtiest full hour of the school day
  const hrs = []; for (let m = S.from; m + 60 <= S.to; m += 30) hrs.push([m, P.meanAir(A, m, 60)]);
  const lo = hrs.reduce((a, b) => b[1] < a[1] ? b : a), hi = hrs.reduce((a, b) => b[1] > a[1] ? b : a);
  const when = feed.sample ? 'On this day' : dayI === 0 ? 'Today' : dayI === 1 ? 'Tomorrow' : 'On ' + dayName(feed.days[dayI], dayI);
  const spread = hi[1] / Math.max(lo[1], .1);
  const worst = P.band(lo[1]).id;
  if (['unhealthy', 'very', 'hazard'].includes(worst)) $('headline').textContent = `${when} the air in ${city} is unhealthy all school day. Plan indoor time.`;
  else if (P.band(hi[1]).id === 'good') $('headline').textContent = `${when} the air in ${city} is good all school day. Go out any time.`;
  else $('headline').textContent = `${when} in ${city}, take the children out at ${P.hhmm(lo[0])}.`;
  $('subline').textContent = spread < 1.15 ? `The air stays about the same all day, near ${num(lo[1])} µg/m³ of fine dust, so moving lessons would not help much.`
    : `The hour from ${P.hhmm(lo[0])} has the least fine dust, ${num(lo[1])} µg/m³. The hour from ${P.hhmm(hi[0])} has ${num(hi[1])}, ${spread >= 1.95 ? spread.toFixed(1) + ' times as much' : Math.round((spread - 1) * 100) + '% more'}.`;

  // timetable
  const g = $('grid'), top = m => (m - S.from) * PX, max = Math.max(...A.slice(Math.floor(S.from / 60), Math.ceil(S.to / 60) + 1), 35);
  g.style.height = top(S.to) + 2 + 'px';
  let h = '';
  for (let m = S.from; m < S.to; m += 60) {
    const c = P.meanAir(A, m, Math.min(60, S.to - m)), b = P.band(c);
    h += `<div class="hr" style="top:${top(m)}px;height:${Math.min(60, S.to - m) * PX}px"><time>${P.hhmm(m)}</time><div class="bar b-${b.id}" style="width:${34 + 56 * c / max}px;height:${Math.min(60, S.to - m) * PX - 2}px" title="${b.name}">${num(c)}</div></div>`;
  }
  if (dayI === 0 && !feed.sample && feed.now > S.from && feed.now < S.to) h += `<div class="now" style="top:${top(feed.now)}px"><span>now</span></div>`;
  for (const a of S.list) {
    const ad = P.advice(A, a), clash = S.list.some(o => o !== a && o.start < a.start + a.minutes && a.start < o.start + o.minutes);
    h += `<button type="button" class="act e-${a.inside ? 'inside' : P.band(ad.c).id}${a.minutes * PX < 40 ? ' short' : ''}${a.id === sel ? ' sel' : ''}${clash ? ' clash' : ''}" data-id="${a.id}" aria-pressed="${a.id === sel}" style="top:${top(a.start)}px;height:${a.minutes * PX - 2}px"><b>${esc(a.name)}</b><span>${P.hhmm(a.start)}, ${a.minutes} min${a.inside ? ', inside' : ''}${clash ? ', overlaps' : ''}</span></button>`;
  }
  const focus = document.activeElement?.classList.contains('act') ? document.activeElement.dataset.id : null;
  g.innerHTML = h; if (focus) g.querySelector(`[data-id="${focus}"]`)?.focus();
  $('key').innerHTML = P.BANDS.map(b => `<span><i class="b-${b.id}"></i>${b.name}</span>`).join('');

  // total
  const was = sum(S.base, A), is = sum(S.list, A), alt = P.replan(A, S.list, S.age, day()), can = sum(alt, A);
  const cut = was > 0 ? Math.round((1 - is / was) * 100) : 0, more = is > 0 ? Math.round((1 - can / is) * 100) : 0;
  const stops = S.list.filter(a => P.advice(A, a).level === 'stop').length;
  $('total').innerHTML = `<p class="big">${!S.list.length ? 'Add an activity to start.' : cut > 0 ? `Each child breathes in ${cut}% less fine dust than with the first plan.` : cut < 0 ? `This plan has ${-cut}% more fine dust than the first one.` : `Each child would breathe in ${num(is)} µg of fine dust in these activities.`}</p>`
    + (cut ? `<p><small>${num(was)} µg before, ${num(is)} µg now.</small></p>` : '')
    + (stops ? `<p>${stops === 1 ? 'One activity should' : stops + ' activities should'} not be outside at the planned time.</p>` : '')
    + (S.list.length ? `<button type="button" id="best" ${more < 1 ? 'disabled' : ''}>${more < 1 ? 'Already at the cleanest times' : `Move to the cleanest times (${more}% less)`}</button>` : '');
  if ($('best')) $('best').onclick = () => { S.list = alt; commit(); };

  panel(A);
  $('sensor-msg').textContent = reading && !feed.sample ? `The forecast for now is ${num(P.airAt(feed.air[0], feed.now))}. Every hour is multiplied by ${k.toFixed(2)}${k === 5 || k === .2 ? ', the limit. Please check the sensor' : ''}.` : 'Optional. City forecasts can miss smoke on your street. Enter a reading and the whole day is scaled to match it.';
}

function panel(A) {
  const a = S.list.find(x => x.id === sel), el = $('panel');
  if (!a) { el.innerHTML = S.list.length ? '<p class="note">Select an activity in the timetable to compare the options for it.</p>' : ''; return; }
  const others = S.list.filter(x => x !== a), ad = P.advice(A, a), outside = { ...a, inside: false };
  const c = P.cleanestStart(A, a, others, day());
  const opts = [{ t: 'As planned now', a, cur: true }];
  if (c && c.start !== a.start) opts.push({ t: `Move to ${P.hhmm(c.start)}`, a: { ...outside, start: c.start } });
  if (!a.inside) opts.push({ t: 'Same time, stay inside', a: { ...a, inside: true } }); else opts.push({ t: 'Same time, go outside', a: outside });
  if (a.effort !== 'light') opts.push({ t: 'Same time, light games only', a: { ...a, effort: 'light' } });
  const d = opts.map(o => P.dose(A, o.a, S.age)), mx = Math.max(...d);
  const kept = document.activeElement?.id;
  el.innerHTML = `<p class="advice" style="border-color:var(--${a.inside ? 'inside' : P.band(ad.c).id})">${ad.text}</p>
  <label class="wide">Activity <input id="f-name" value="${esc(a.name)}" maxlength="40"></label>
  <div class="fields"><label>Starts at <input type="time" id="f-start" step="300" value="${P.hhmm(a.start)}"></label><label>Minutes <input type="number" id="f-min" min="10" max="240" step="5" value="${a.minutes}"></label>
  <label>Effort <select id="f-eff"><option value="light">Light: slow walk</option><option value="moderate">Moderate: brisk walk, play</option><option value="high">High: running, sport</option></select></label>
  <label>Place <select id="f-in"><option value="0">Outside</option><option value="1">Inside</option></select></label></div>
  <label class="check"><input type="checkbox" id="f-lock" ${a.locked ? 'checked' : ''}> This time can't change</label>
  <fieldset class="opts"><legend>Fine dust breathed in by one child</legend>${opts.map((o, i) => `<button type="button" class="opt${o.cur ? ' cur' : ''}" data-o="${i}" ${o.cur ? 'disabled' : ''}><span>${o.t}</span><b>${num(d[i])} µg</b><i style="width:${100 * d[i] / mx}%"></i></button>`).join('')}</fieldset>
  <button type="button" class="link" id="f-del">Delete this activity</button>`;
  $('f-eff').value = a.effort; $('f-in').value = a.inside ? 1 : 0;
  if (kept?.startsWith('f-')) $(kept)?.focus();
  const on = (id, f) => $(id).onchange = e => { f(e.target); commit(); };
  on('f-name', t => a.name = t.value.trim() || 'Activity');
  on('f-start', t => { if (t.value) a.start = clamp(P.toMin(t.value), a); });
  on('f-min', t => { a.minutes = Math.min(Math.max(+t.value || 10, 10), 240, S.to - S.from); a.start = clamp(a.start, a); base(a, 'minutes'); });
  on('f-eff', t => a.effort = t.value); on('f-in', t => a.inside = t.value === '1'); on('f-lock', t => a.locked = t.checked);
  el.querySelectorAll('.opt').forEach(b => b.onclick = () => { Object.assign(a, opts[b.dataset.o].a); commit(); });
  $('f-del').onclick = () => { S.list = others; S.base = S.base.filter(x => x.id !== a.id); sel = null; commit(); };
}
// A longer or shorter lesson is a new lesson, not a saving: keep the first plan's length equal.
const base = (a, key) => { const b = S.base.find(x => x.id === a.id); if (b) { b[key] = a[key]; b.start = clamp(b.start, b); } };
const clamp = (m, a) => Math.min(Math.max(Math.round(m / 5) * 5, S.from), S.to - a.minutes);
const commit = () => { save(); render(); };

// drag and keyboard
let drag = null;
$('grid').addEventListener('pointerdown', e => {
  const b = e.target.closest('.act'); if (!b) return;
  const a = S.list.find(x => x.id === +b.dataset.id); drag = { a, y: e.clientY, s: a.start, id: e.pointerId, moved: false };
  $('grid').setPointerCapture(e.pointerId);
});
$('grid').addEventListener('pointermove', e => {
  if (!drag) return; const n = clamp(drag.s + (e.clientY - drag.y) / PX, drag.a);
  if (Math.abs(e.clientY - drag.y) > 4) drag.moved = true;
  if (drag.moved && !drag.a.locked && n !== drag.a.start) { drag.a.start = n; sel = drag.a.id; render(); }
});
const drop = () => { if (!drag) return; sel = drag.a.id; drag = null; commit(); };
$('grid').addEventListener('pointerup', drop); $('grid').addEventListener('pointercancel', drop);
$('grid').addEventListener('keydown', e => {
  const b = e.target.closest('.act'); if (!b) return; const a = S.list.find(x => x.id === +b.dataset.id);
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); sel = a.id; render(); }
  if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && !a.locked) { e.preventDefault(); a.start = clamp(a.start + (e.key === 'ArrowUp' ? -5 : 5), a); sel = a.id; commit(); }
});

$('days').onclick = e => { const b = e.target.closest('button'); if (b) { dayI = +b.dataset.d; render(); } };
$('place').onsubmit = async e => {
  e.preventDefault(); const q = $('city').value.trim(), box = $('hits'); if (!q) return;
  try {
    const j = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=5&language=en`).then(r => r.json());
    const L = j.results || [];
    if (!L.length) { $('place-msg').textContent = `No place called “${q}” was found. Try the nearest town.`; return; }
    const pick = x => { S.city = { name: x.name, lat: x.latitude, lon: x.longitude }; box.hidden = true; reading = 0; $('sensor').value = ''; save(); load(); };
    if (L.length === 1) return pick(L[0]);
    box.innerHTML = L.map((x, i) => `<button type="button" data-i="${i}">${esc([x.name, x.admin1, x.country].filter((v, n, all) => v && all.indexOf(v) === n).join(', '))}</button>`).join('');
    box.hidden = false; box.onclick = ev => { const b = ev.target.closest('button'); if (b) pick(L[b.dataset.i]); }; box.querySelector('button').focus();
  } catch { $('place-msg').textContent = 'The city search did not load. Check the connection and try again.'; }
};
document.addEventListener('click', e => { if (!e.target.closest('.place')) $('hits').hidden = true; });
for (const id of ['from', 'to']) $(id).onchange = e => {
  const v = P.toMin(e.target.value || '08:00'), longest = Math.max(120, ...S.list.map(a => a.minutes));
  if (id === 'from') S.from = Math.min(v, S.to - longest); else S.to = Math.max(v, S.from + longest);
  S.list.concat(S.base).forEach(a => a.start = clamp(a.start, a)); commit();
};
$('age').innerHTML = Object.entries(P.AGES).map(([v, a]) => `<option value="${v}">${a.label}</option>`).join('');
$('age').onchange = e => { S.age = e.target.value; commit(); };
$('sensor').oninput = e => { reading = +e.target.value || 0; render(); };
$('add').onclick = () => {
  const a = { id: Math.max(0, ...S.list.map(x => x.id), ...S.base.map(x => x.id)) + 1, name: 'New activity', minutes: 30, effort: 'moderate', start: S.from };
  for (let s = S.from; s + 30 <= S.to; s += 5) if (!S.list.some(o => s < o.start + o.minutes && o.start < s + 30)) { a.start = s; break; }
  S.list.push(a); S.base.push({ ...a }); sel = a.id; commit(); $('f-name').select();
};
$('reset').onclick = () => { S.list = START(); S.from = 480; S.to = 960; S.base = START(); sel = null; commit(); };

// door sign
const T = {
  en: { n: 'English', loc: 'en-GB', go: 'We play outside!', mix: 'Today we choose the clean hours.', stop: 'Dirty air today. We play inside.', none: 'No outdoor activities today.', a: { go: 'Go outside', care: 'Outside, calm games', change: 'Slow down: no running', stop: 'Not outside', inside: 'Inside' }, f: 'If you cough or it is hard to breathe, tell a teacher at once.' },
  ru: { n: 'Русский', loc: 'ru', go: 'Играем на улице!', mix: 'Сегодня гуляем, когда воздух чище.', stop: 'Воздух грязный. Играем внутри.', none: 'Сегодня прогулок нет.', a: { go: 'Идём на улицу', care: 'На улице, спокойные игры', change: 'Спокойнее: не бегаем', stop: 'На улицу нельзя', inside: 'В помещении' }, f: 'Если кашляешь или трудно дышать, сразу скажи учителю.' },
  kk: { n: 'Қазақша', loc: 'kk', go: 'Далада ойнаймыз!', mix: 'Бүгін ауа таза сағатта шығамыз.', stop: 'Ауа лас. Ішінде ойнаймыз.', none: 'Бүгін далаға шықпаймыз.', a: { go: 'Далаға шығамыз', care: 'Далада, тыныш ойындар', change: 'Баяуырақ: жүгірмейміз', stop: 'Далаға шығуға болмайды', inside: 'Ішінде' }, f: 'Жөтелсең немесе тыныс алу қиын болса, мұғалімге бірден айт.' },
};
// Many browsers do not know Kazakh dates, so they are written here.
const KK = { d: ['Жексенбі', 'Дүйсенбі', 'Сейсенбі', 'Сәрсенбі', 'Бейсенбі', 'Жұма', 'Сенбі'], m: ['қаңтар', 'ақпан', 'наурыз', 'сәуір', 'мамыр', 'маусым', 'шілде', 'тамыз', 'қыркүйек', 'қазан', 'қараша', 'желтоқсан'] };
function signDate(iso, loc) {
  const d = new Date(iso + 'T12:00:00Z');
  return loc === 'kk' ? `${KK.d[d.getUTCDay()]}, ${d.getUTCDate()} ${KK.m[d.getUTCMonth()]}` : d.toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
}
function poster() {
  const A = air(), t = T[lang], L = [...S.list].sort((x, y) => x.start - y.start), lv = L.map(a => P.advice(A, a).level);
  const say = !L.length ? t.none : lv.every(x => x === 'go') && P.band(Math.max(...L.map(a => P.meanAir(A, a.start, a.minutes)))).id === 'good' ? t.go : lv.every(x => x === 'stop' || x === 'inside') ? t.stop : t.mix;
  const col = { go: 'good', care: 'moderate', change: 'sensitive', stop: 'unhealthy', inside: 'line' };
  $('langs').innerHTML = Object.entries(T).map(([v, x]) => `<button type="button" data-l="${v}" aria-pressed="${v === lang}">${x.n}</button>`).join('');
  $('poster').lang = lang;
  $('poster').innerHTML = `<p class="date">${signDate(feed.days[dayI], t.loc)}</p><p class="say">${say}</p>
  <table>${L.map((a, i) => `<tr><td style="border-left-color:var(--${col[lv[i]]})">${P.hhmm(a.start)}</td><td><b>${esc(a.name)}</b><br>${t.a[lv[i]]}</td></tr>`).join('')}</table><p class="foot">${t.f}</p>`;
}
$('sign').onclick = () => { poster(); $('signbox').showModal(); };
$('langs').onclick = e => { const b = e.target.closest('button'); if (b) { lang = b.dataset.l; poster(); } };
$('closesign').onclick = () => $('signbox').close(); $('doprint').onclick = () => print();

load();
