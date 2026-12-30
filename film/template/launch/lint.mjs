// The edit rules, checked in Node on a film the schema passed (spec.mjs validate) and its lift index, before any capture.
// lint(film, index) -> { errors, warnings, legible }; film is film.json with its brand. Findings are { code, shot, at,
// detail } (shot a scene id or null for the film, at its first frame); legible is every text size it measured at the phone
// width. It judges compose.mjs scheduleOf, the same tracks, text and beats the page plays. An error stops a render: only
// real problems are errors. Style rules warn.
import { CAPTION_MIN, FPS, STAGE, DISPLAY, centre, clampPad, directed, fit, pointerBox, scheduleOf, shotClock, track } from './compose.mjs';
import { bookendClock } from './bookends.mjs';
import { darkAccent } from '../brand.mjs';
import { ease, lerp } from './ease.mjs';

export const RULES = {
  length: { min: 10, aim: 35, max: 45 }, // seconds: past aim warns, outside min..max fails
  lead: { overlap: 0.25, share: 0.5 }, // two primary moves overlap by at most 0.25 s or half the shorter one
  read: { wps: 2.5, pad: 0.5, floor: { wps: 4, pad: 0.3 } }, // words / wps + pad seconds to read a line well, or at all
  words: { max: [3, 5, 3], captions: 3 }, // words per caption, and captions in the film
  accent: { words: 1 },
  legible: { display: DISPLAY, caption: CAPTION_MIN, read: 12, click: 16 }, // px on a phone; only captions and the title can fail
  endHold: { hold: 1 }, // seconds the end card holds once its click and its address have landed
  cuts: { perSecond: 1 },
  room: { edge: 0.02 }, // the share of the stage kept clear beside the part a shot reads or clicks
};

const slope = (token, at) => { const f = ease(token), h = 0.04; return at === 0 ? (f(h) - f(0)) / h : (f(1) - f(1 - h)) / h; };
const toDisplay = (px) => (px * DISPLAY) / STAGE.w;
const area = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const holds = (a, b) => b.x >= a.x - 0.01 && b.y >= a.y - 0.01 && b.x + b.w <= a.x + a.w + 0.01 && b.y + b.h <= a.y + a.h + 0.01; // a holds b
const isPart = (r) => typeof r === 'string';
const partOf = (r) => (isPart(r) ? r : r && typeof r === 'object' && typeof r.part === 'string' ? r.part : null);

// A body shot's camera in Node: its keys (compose.mjs buildScene) on the index's part boxes, without the creep, the arc,
// the tilt and the entrance and exit zooms (within the 3 % creep of the page).
// at(t) -> { S, x, y } (x, y: where the focus point sits on screen); screen(c, box) -> the box on the stage.
export function camera(K, lift) {
  const L = K.layout, { tracks, moves } = shotClock(K);
  const box = (r) => {
    if (r === null || r === undefined) return { x: 0, y: 0, w: lift.w, h: lift.h };
    const n = partOf(r);
    return n ? lift.regions[n] : r; // { part, text }: its part's box (the words sit inside; the page boxes them alone)
  };
  const fp = centre(box(L.focus.region)), E = fit(box(L.establish.region), L.establish.box, L.establish.fit);
  const on = (F, a) => ({ S: F.S, x: F.c.x + F.S * (fp.x - a.x), y: F.c.y + F.S * (fp.y - a.y) });
  const keys = [{ S: E.S, ...on(E, E.a), region: L.establish.region }];
  if (moves.length) {
    L.moves.forEach((m) => { const F = fit(box(m.to.region), m.to.box, m.to.fit); keys.push({ ...on(F, F.a), region: m.to.region }); });
  } else if (!tracks.focus.none) {
    const F = fit(box(L.focus.region), L.focus.box, L.focus.fit);
    keys.push({ ...on(F, centre(box(L.focus.region))), region: L.focus.region });
  }
  const mix = (a, b, p) => ({ S: Math.exp(lerp(Math.log(a.S), Math.log(b.S), p)), x: lerp(a.x, b.x, p), y: lerp(a.y, b.y, p) });
  const at = (t) => {
    if (moves.length) {
      const i = moves.findIndex((tr) => t < tr.at + tr.dur);
      return i < 0 ? keys.at(-1) : mix(keys[i], keys[i + 1], t <= moves[i].at ? 0 : moves[i].p(t));
    }
    return keys.length > 1 ? mix(keys[0], keys[1], tracks.focus.p(t) - tracks.unfocus.p(t)) : keys[0];
  };
  const screen = (c, b) => ({ x: c.x + c.S * (b.x - fp.x), y: c.y + c.S * (b.y - fp.y), w: c.S * b.w, h: c.S * b.h });
  return { keys, at, screen, box };
}

export function lint(film, index) {
  const sch = scheduleOf(film);
  const { T, shots, starts } = sch;
  const errors = [], warnings = [], legible = [];
  const first = Object.fromEntries(shots.map((sh, k) => [sh.id, Math.round(starts[k] * FPS)]));
  const add = (list) => (code, shot, detail) => list.push({ code, shot, at: shot === null ? null : first[shot] ?? null, detail });
  const error = add(errors), warn = add(warnings);
  const sceneOf = (name) => name.split('.')[0];
  const r2 = (x) => +x.toFixed(2);

  if (T < RULES.length.min || T > RULES.length.max) error('LAUNCH_LENGTH', null, `${T} s (${RULES.length.min} to ${RULES.length.max} s)`);
  else if (T > RULES.length.aim) warn('LAUNCH_LENGTH', null, `${T} s, past the ${RULES.length.aim} s a launch film aims for (at most ${RULES.length.max} s)`);

  // Eases: nothing linear; an entrance decelerates, an exit accelerates (ambient tracks drift as they like).
  const fg = sch.tracks.filter((x) => x.role !== 'ambient');
  for (const x of fg) {
    const who = x.name.startsWith('caption') ? null : sceneOf(x.name);
    if (x.token === 'linear') error('EASE_LINEAR', who, `${x.name} is linear`);
    else if (x.kind === 'in' && !(slope(x.token, 0) > slope(x.token, 1))) error('EASE_LINEAR', who, `${x.name} (${x.token}) is an entrance that does not decelerate`);
    else if (x.kind === 'out' && !(slope(x.token, 1) > slope(x.token, 0))) error('EASE_LINEAR', who, `${x.name} (${x.token}) is an exit that does not accelerate`);
  }

  const dark = film.brand && darkAccent(film.brand.accent);
  if (dark) (dark.fatal ? error : warn)(dark.issue.code, null, dark.issue.detail);

  // One lead at a time: two primary moves overlap by at most a relay.
  const prim = fg.filter((x) => x.role === 'primary').sort((a, b) => a.at - b.at);
  for (let i = 0; i < prim.length; i += 1) {
    for (let j = i + 1; j < prim.length; j += 1) {
      const [p, q] = [prim[i], prim[j]];
      const ov = Math.min(p.at + p.dur, q.at + q.dur) - Math.max(p.at, q.at);
      const max = Math.max(RULES.lead.overlap, RULES.lead.share * Math.min(p.dur, q.dur));
      if (ov > max + 1e-6) warn('ONE_LEAD', p.name.startsWith('caption') ? sceneOf(q.name) : sceneOf(p.name), `${p.name} and ${q.name} overlap ${r2(ov)} s (at most ${r2(max)} s)`);
    }
  }

  // Captions and the title: read time, words, their clock against the cuts and the end card, their size.
  const end = shots.findIndex((sh) => sh.bookend === 'end');
  const endAt = end < 0 ? T : starts[end];
  const body = shots.map((sh, k) => [sh, k]).filter(([sh]) => !sh.bookend);
  const cuts = body.slice(1).map(([, k]) => starts[k]); // a cut between two body shots
  const captions = film.captions ?? [];
  for (const x of sch.text.filter((y) => y.key === 'title.headline' || /^caption\d+$/.test(y.key))) {
    const need = x.words / RULES.read.wps + RULES.read.pad, floor = x.words / RULES.read.floor.wps + RULES.read.floor.pad;
    const shown = x.shown[1] - x.shown[0], who = x.key === 'title.headline' ? 'title' : null;
    if (shown < floor - 1e-6) error('CAPTION_READ', who, `${x.key} is fully shown ${r2(shown)} s, under the ${r2(floor)} s nobody reads ${x.words} words in (${r2(need)} s to read them well)`);
    else if (shown < need - 1e-6) warn('CAPTION_READ', who, `${x.key} is fully shown ${r2(shown)} s, ${x.words} words need ${r2(need)} s`);
    legible.push({ shot: who, what: x.key, px: x.display, min: RULES.legible.caption });
    if (x.display < RULES.legible.caption) error('PHONE_LEGIBLE', who, `${x.key} at ${x.size} px reads ${x.display} px at ${DISPLAY} (at least ${RULES.legible.caption})`);
  }
  captions.forEach((cp, i) => {
    const words = cp.text.split(/\s+/).length, max = RULES.words.max[Math.min(i, RULES.words.max.length - 1)];
    if (words > max) warn('CAPTION_WORDS', null, `caption ${i + 1} "${cp.text}" has ${words} words (at most ${max})`);
    const out = sch.capAt + cp.out[0] + cp.out[1];
    if (out > endAt + 1e-6) error('CAPTION_OVER_END', 'end', `caption ${i + 1} is out at ${r2(out)} s, after the end card rises at ${r2(endAt)} s`);
  });
  // Two captions up at once are drawn over each other, unless they sit apart.
  captions.forEach((q, j) => captions.slice(0, j).forEach((p, i) => {
    const place = (cp) => cp.at ?? film.layout?.text?.headline ?? [960, 150], size = Math.max(...[p, q].map((cp) => cp.style?.size ?? film.type.headline.size));
    const near = [0, 1].every((k) => Math.abs(place(p)[k] - place(q)[k]) < size);
    const from = Math.max(p.in[0], q.in[0]), to = Math.min(p.out[0] + p.out[1], q.out[0] + q.out[1]);
    if (near && from < to - 1e-6) error('CAPTION_OVERLAP', null, `captions ${i + 1} and ${j + 1} are both up in one place from ${r2(from)} to ${r2(to)} s of the caption clock: end one before the next starts, or move it with "at"`);
  }));
  for (const [who, a] of [['title', film.bookends?.title?.accent], ...captions.map((cp, i) => [`caption ${i + 1}`, cp.accent])]) {
    const n = typeof a === 'string' ? a.split(' ').length : 0;
    if (n > RULES.accent.words) warn('ACCENT_WORDS', who === 'title' ? 'title' : null, `${who}'s accent "${a}" is ${n} words: one key word reads best`);
  }
  if (captions.length > RULES.words.captions) warn('CAPTION_PER_CUT', null, `${captions.length} captions (at most ${RULES.words.captions}: they tell the story on their own clock)`);
  else if (captions.length > 1 && cuts.length && !captions.some((cp) => cuts.some((c) => c > sch.capAt + cp.in[0] && c < sch.capAt + cp.out[0] + cp.out[1]))) {
    warn('CAPTION_PER_CUT', null, `no caption is on screen across a cut (cuts at ${cuts.map(r2).join(', ')} s): one caption per cut`);
  }

  // The hero is the longest body shot.
  const hero = body.find(([sh]) => sh.id === film.hit?.shot)?.[0];
  const longer = hero ? body.filter(([sh]) => sh.D > hero.D + 1e-6).map(([sh]) => `${sh.id} ${sh.D} s`) : [];
  if (longer.length) warn('HERO_SHORT', hero.id, `the hero runs ${hero.D} s, shorter than ${longer.join(', ')}: give the hero the longest shot`);

  // Cuts: at most one in any second.
  const cutFrames = shots.slice(1).map((_, i) => Math.round(starts[i + 1] * FPS));
  cutFrames.forEach((f, i) => {
    if (i && f - cutFrames[i - 1] < FPS / RULES.cuts.perSecond) warn('CUTS_PER_SECOND', shots[i + 1].id, `cuts at f${cutFrames[i - 1]} and f${f}, ${f - cutFrames[i - 1]} frames apart (at most ${RULES.cuts.perSecond} a second)`);
  });

  // The last element needs a still second before the film cuts.
  if (end >= 0) {
    const { click, typed, tr } = bookendClock('end', shots[end], film.motion, sch.durs[end], track);
    const last = tr.url ? Math.max(click, typed) : tr.logo.at + tr.logo.dur;
    if (last + RULES.endHold.hold > sch.durs[end] + 1e-6) error('END_HOLD', 'end', `the ${!tr.url ? 'logo' : click > typed ? 'click' : 'URL'} lands at ${r2(last)} s of ${r2(sch.durs[end])} s, ${r2(sch.durs[end] - last)} s before the end (at least ${RULES.endHold.hold} s)`);
  }

  // The end card's own sizes: reported, not failed.
  for (const x of sch.text.filter((y) => y.key.startsWith('end.'))) legible.push({ shot: 'end', what: x.key, px: x.display, min: null });

  // Body shots: the camera keys on the lift index.
  for (const [sh] of body) {
    const lift = index.lifts[sh.end];
    if (!lift) continue; // the schema reports a missing lift
    const K = directed(film, sh), L = K.layout, cam = camera(K, lift);
    const minText = (r) => { const n = partOf(r); return n ? lift.regions[n]?.minTextPx ?? null : null; };
    // Body-shot sizes are reported, not warned: the smallest text of a framed part is often a side label nobody has to read.
    // the read: at the closest key, the text the shot must read (read.px, else its value's, else the key's part's)
    const close = cam.keys.reduce((a, b) => (b.S > a.S ? b : a));
    const px = sh.read?.px ?? minText(sh.regions?.value) ?? minText(close.region);
    if (px) {
      const d = r2(toDisplay(px * close.S));
      legible.push({ shot: sh.id, what: `read ${sh.read?.what ?? sh.regions?.value ?? partOf(close.region)}`, px: d, min: RULES.legible.read });
    }
    // every camera key past the opening that frames a part reads that part's text
    cam.keys.slice(1).forEach((key, i) => {
      const m = L.moves ? minText(key.region) : null;
      if (!m) return;
      const d = r2(toDisplay(m * key.S));
      legible.push({ shot: sh.id, what: `key ${i + 1} ${partOf(key.region)}`, px: d, min: RULES.legible.read });
    });
    // the click: the clicked part's height at the click
    const Pp = L.pointer, clickAt = Pp ? Pp.click ?? Pp.glide[0] + Pp.glide[1] : null;
    const clickBox = Pp && pointerBox(K, index.lifts[sh.start]?.regions[Pp.to], cam.box(Pp.to));
    if (Pp && partOf(Pp.to)) {
      const c = cam.at(clickAt), b = clickBox, d = r2(toDisplay(b.h * c.S));
      legible.push({ shot: sh.id, what: `click ${partOf(Pp.to)}`, px: d, min: RULES.legible.click });
    }
    // breathing room: the part it reads at its still, the part it clicks at the click (named parts; the page boxes words)
    const room = (b) => Math.min(Math.min(b.x, STAGE.w - b.x - b.w) / STAGE.w, Math.min(b.y, STAGE.h - b.y - b.h) / STAGE.h);
    const still = (sh.pacing?.beats ?? []).map((b) => b.at).filter((x) => x < (sh.pacing?.ui?.out?.[0] ?? Infinity)).at(-1) ?? sh.D / 2;
    for (const [r, t, when, b] of [[sh.regions?.value, still, `its still (${r2(still)} s)`, lift.regions[sh.regions?.value]], [Pp?.to, clickAt, `its click (${clickAt} s)`, clickBox]]) {
      if (!isPart(r) || !lift.regions[r]) continue;
      const q = room(cam.screen(cam.at(t), b));
      if (q < RULES.room.edge) warn('CRAMPED', sh.id, `${r} ${q < 0 ? 'runs off the stage' : `sits ${r2(q * 100)} % from the stage edge`} at ${when} (keep it at least ${RULES.room.edge * 100} % inside)`);
    }
    // highlights: a lights hole round a named part, its pad clamped as the page clamps it, never crosses a neighbour
    const parts = Object.entries(lift.regions);
    for (const [i, h] of (L.lights?.holes ?? []).entries()) {
      if (!isPart(h.region) || !lift.regions[h.region]) continue; // { part, text }: the page boxes the words
      const b = lift.regions[h.region], p = L.lights.pad ?? 6;
      const c = clampPad(b, p, parts.map(([, x]) => x));
      const hole = { x: b.x - c.l, y: b.y - c.t, w: b.w + c.l + c.r, h: b.h + c.t + c.d };
      const hit = parts.filter(([n, x]) => n !== h.region && !holds(x, b) && !holds(b, x) && area(hole, x) > 0.01).map(([n]) => n);
      if (hit.length) error('HIGHLIGHT_SPILL', sh.id, `lights hole ${i + 1} on ${h.region} crosses ${hit.join(', ')}`);
    }
  }
  return { errors, warnings, legible };
}
