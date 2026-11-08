import assert from 'node:assert/strict';
import test from 'node:test';

const qwen = await import('../tui/ascii-qwen.js').catch(() => ({}));
const plain = frame => frame.replace(/<[^>]*>/g, '');

test('draws a recognisable, bounded ASCII mark with open space between its arms', () => {
  assert.equal(typeof qwen.createQwenRenderer, 'function');
  const frame = plain(qwen.createQwenRenderer()(0));
  const rows = frame.split('\n');
  assert.equal(rows.length, 28);
  assert.ok(rows.every(row => row.length === 44));
  assert.ok(frame.replace(/\s/g, '').length > 250, 'the front face must not disappear');
  assert.ok(rows.slice(10, 18).some(row => /\S {3,}\S/.test(row)), 'retain the gaps between the three arms');
  assert.ok(new Set(frame.replace(/\s/g, '')).size >= 5, 'ASCII should use several readable glyphs');
});

test('rotates the whole Qwen mark in depth and completes a seamless revolution', () => {
  assert.equal(typeof qwen.createQwenRenderer, 'function');
  const draw = qwen.createQwenRenderer();
  assert.notEqual(draw(0), draw(0.8));
  const edge = plain(draw(Math.PI / 2)).replace(/\s/g, '');
  assert.ok(edge.length > 25, 'an extruded edge remains visible side-on');
  assert.equal(draw(0), draw(Math.PI * 2));
});

test('keeps frames bounded at mobile dimensions and rejects non-finite rotation', () => {
  assert.equal(typeof qwen.createQwenRenderer, 'function');
  const draw = qwen.createQwenRenderer({width: 28, height: 18});
  for (const angle of [0, 0.3, 1.5, 3, 4.7, 6, NaN, Infinity]) {
    const rows = plain(draw(angle)).split('\n');
    assert.equal(rows.length, 18);
    assert.ok(rows.every(row => row.length === 28));
    assert.ok(rows.join('').trim().length > 10);
  }
});

test('animation respects reduced motion, visibility and navigation cleanup', () => {
  assert.equal(typeof qwen.setupAsciiQwen, 'function');
  const motion = new EventTarget();
  motion.matches = true;
  const page = new EventTarget();
  page.hidden = false;
  const frames = new Map();
  let id = 0;
  const env = {
    document: page,
    matchMedia: () => motion,
    now: () => 0,
    requestFrame: fn => { frames.set(++id, fn); return id; },
    cancelFrame: key => frames.delete(key),
  };
  const element = {innerHTML: '', isConnected: true};
  const stop = qwen.setupAsciiQwen(element, env);
  assert.ok(plain(element.innerHTML).trim().length > 200);
  assert.equal(frames.size, 0);
  motion.matches = false;
  motion.dispatchEvent(new Event('change'));
  assert.equal(frames.size, 1);
  const [frameId, tick] = frames.entries().next().value;
  frames.delete(frameId);
  const first = element.innerHTML;
  tick(100);
  assert.notEqual(element.innerHTML, first);
  assert.equal(frames.size, 1);
  page.hidden = true;
  page.dispatchEvent(new Event('visibilitychange'));
  assert.equal(frames.size, 0);
  page.hidden = false;
  page.dispatchEvent(new Event('visibilitychange'));
  assert.equal(frames.size, 1);
  stop();
  assert.equal(frames.size, 0);
  page.dispatchEvent(new Event('visibilitychange'));
  motion.dispatchEvent(new Event('change'));
  assert.equal(frames.size, 0, 'leaving Qwen must not restart its animation');
});
