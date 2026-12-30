import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compileGraphic } from './graphic.mjs';

function draw(run, t) {
  const calls = [];
  const ctx = { beginPath() {}, fill() {}, stroke() {}, createLinearGradient: () => ({ addColorStop: (...args) => calls.push(args) }) };
  for (const name of ['rect', 'ellipse', 'moveTo', 'lineTo', 'bezierCurveTo', 'quadraticCurveTo', 'closePath']) {
    ctx[name] = (...args) => calls.push([name, ...args]);
  }
  run(ctx, t, 4);
  return calls;
}

test('time, repeats and gradients resolve deterministically even when seeking backwards', () => {
  const run = compileGraphic([
    ['let', 'open', 'ease(0,1,u)'],
    ['repeat', 3, [
      ['let', 'x', 'mix(0,200,i)*open'],
      ['rect', '#000000', 1, 0, 'x', '3+n*2', '20-4-2', 't*2'],
    ]],
    ['path', ['linear', 0, 0, 1, 0, '#123456', '#eeeeee00'], 1, 2, 'M', 0, 'cos(pi)', 'L', '2*(3+1)', '-2+4', 'Z'],
  ]);
  const mid = draw(run, 2);
  assert.deepEqual(mid, [
    ['rect', 0, 3, 14, 4], ['rect', 50, 5, 14, 4], ['rect', 100, 7, 14, 4],
    ['moveTo', 0, -1], ['lineTo', 8, 2], ['closePath'], [0, '#123456'], [1, '#eeeeee00'],
  ]);
  assert.notDeepEqual(draw(run, 0), mid);
  assert.deepEqual(draw(run, 2), mid);
});

test('drawing commands only allow bounded arithmetic, paint and geometry', () => {
  const rect = ['rect', '#123456', 1, 0, 0, 0, 2, 2];
  for (const value of ['document.cookie', 'eval(2)', 'constructor', '3 3', 'sin()', 't;alert(1)', 'min(1)', 'i', '@', '2+'.repeat(200)]) {
    assert.throws(() => compileGraphic([[...rect.slice(0, -1), value]]));
  }
  for (const program of [
    [], [null], [['let', 'a', 0]], [['let', 't', 1], rect], [['repeat', 257, [rect]]],
    [['repeat', 256, Array(6).fill(rect)]], [['repeat', 8, [['repeat', 4, [rect]]]]],
    [['path', '#123456', 1, 1, 'M', 0, 0, 'Q', 1, 2]], [['path', 'url(x)', 1, 1, 'M', 0, 0]],
    [['image', '#123456', 1, 1]], [['rect', ['radial', 1, 2, 3, 'red', '#000000'], 1, 0, 1, 2, 3, 4]],
  ]) assert.throws(() => compileGraphic(program));
});

test('lettering fits its box without stretching and uses literal text and bundled fonts', () => {
  const row = ['text', '#aabbcc', 'ease(0,1,t)', 'README.md', 'mono', 'left', '100+50*t', 400, 60, 240];
  const ctx = { measureText() { return { width: 480 }; }, fillText(...args) { this.last = args; } };
  const program = compileGraphic([row]);
  program(ctx, 0, 4);
  assert.equal(ctx.last, undefined);
  program(ctx, 1, 4);
  assert.equal(ctx.font, '500 30px "Launch Plex Mono"');
  assert.equal(ctx.fillStyle, '#aabbcc');
  assert.equal(ctx.textAlign, 'left');
  assert.equal(ctx.textBaseline, 'middle');
  assert.deepEqual(ctx.last, ['README.md', 150, 400]);
  for (const [i, value] of [[3, 'a\nb'], [3, 'x'.repeat(81)], [4, 'arbitrary'], [5, 'top'], [9, 'document.cookie']]) {
    assert.throws(() => compileGraphic([row.with(i, value)]));
  }
  assert.throws(() => compileGraphic([['repeat', 256, [row.with(3, 'x'.repeat(80)), row]]]));
});

test('only top-level opening objects can be anchored to a real part', () => {
  const layer = ['land', 'name', [100, 200, 300, 400], [['rect', '#ffffff', 1, 0, 100, 200, 300, 400]]];
  assert.throws(() => compileGraphic([layer]));
  assert.throws(() => compileGraphic([['repeat', 4, [layer]]], () => {}));
  assert.throws(() => compileGraphic([layer.with(2, [20, 30, 0, 1])], () => {}));
  const ctx = { save() {}, restore() {}, beginPath() {}, rect() {}, fill() {} };
  compileGraphic([layer], (part, box) => {
    assert.equal(part, 'name');
    assert.deepEqual(box, layer[2]);
    return c => { c.moved = true; };
  })(ctx, 1, 3);
  assert.ok(ctx.moved);
});
