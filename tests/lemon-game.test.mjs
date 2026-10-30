import assert from 'node:assert/strict';
import test from 'node:test';

let engine = {};
try { engine = await import('../tui/lemon-engine.js'); } catch (error) {
  if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error;
}

function game() {
  assert.equal(typeof engine.createGame, 'function', 'the secret arcade engine is available');
  const state = engine.createGame(80);
  engine.startGame(state);
  return state;
}

// These fixtures exercise gameplay outcomes, not canvas drawing or source text.
test('the arcade waits for start and resets a run without losing the record', () => {
  assert.equal(typeof engine.createGame, 'function');
  const state = engine.createGame(80);
  engine.stepGame(state, 0.05, { axis: 1 });
  assert.equal(state.mode, 'ready');
  assert.equal(state.playerX, 240);
  engine.startGame(state);
  state.score = 120;
  state.lives = 0;
  state.mode = 'over';
  engine.startGame(state);
  assert.equal(state.best, 120);
  assert.equal(state.score, 0);
  assert.equal(state.lives, 3);
  assert.equal(state.mode, 'playing');
});

test('keyboard movement and pointer movement stay inside the playfield', () => {
  const state = game();
  engine.stepGame(state, 0.05, { axis: 1 });
  assert.ok(state.playerX > 240);
  engine.stepGame(state, 0.05, { targetX: -100 });
  assert.equal(state.playerX, 16);
  engine.stepGame(state, 0.05, { targetX: 900 });
  assert.equal(state.playerX, 464);
});

test('catching fruit awards points and builds a combo; a missed fruit resets it', () => {
  const state = game();
  state.spawnIn = 99;
  state.items = [{ x: 240, y: 197, kind: 'lemon', speed: 60 }];
  engine.stepGame(state, 0.05);
  assert.equal(state.score, 10);
  assert.equal(state.combo, 1);
  assert.equal(state.items.length, 0);
  state.items = [{ x: 30, y: 250, kind: 'lemon', speed: 60 }];
  engine.stepGame(state, 0.05);
  assert.equal(state.combo, 0);
  assert.equal(state.score, 10);
});

test('golden fruit rewards a bonus and updates the record', () => {
  const state = game();
  state.score = 60;
  state.items = [{ x: 240, y: 197, kind: 'gold', speed: 60 }];
  engine.stepGame(state, 0.05);
  assert.equal(state.score, 110);
  assert.equal(state.best, 110);
});

test('bugs cost a heart, but a short grace period prevents stacked damage', () => {
  const state = game();
  state.combo = 7;
  state.items = [
    { x: 240, y: 197, kind: 'bug', speed: 60 },
    { x: 240, y: 197, kind: 'bug', speed: 60 },
  ];
  engine.stepGame(state, 0.05);
  assert.equal(state.lives, 2);
  assert.equal(state.combo, 0);
  assert.ok(state.invulnerable > 0);
});

test('the last hit ends the run and no further simulation happens', () => {
  const state = game();
  state.lives = 1;
  state.items = [{ x: 240, y: 197, kind: 'bug', speed: 60 }];
  engine.stepGame(state, 0.05);
  assert.equal(state.mode, 'over');
  const time = state.elapsed;
  engine.stepGame(state, 0.05, { axis: 1 });
  assert.equal(state.elapsed, time);
});

test('pause freezes the run and resumes only on request', () => {
  const state = game();
  engine.togglePause(state);
  engine.stepGame(state, 0.05, { axis: 1 });
  assert.equal(state.mode, 'paused');
  assert.equal(state.elapsed, 0);
  assert.equal(state.playerX, 240);
  engine.togglePause(state);
  engine.stepGame(state, 0.05, { axis: 1 });
  assert.equal(state.mode, 'playing');
  assert.ok(state.elapsed > 0);
});

test('spawns playable items and clamps long frames instead of teleporting hazards', () => {
  const state = game();
  state.spawnIn = 0;
  engine.stepGame(state, 10, {}, () => 0.5);
  assert.equal(state.items.length, 1);
  assert.ok(state.items[0].x >= 18 && state.items[0].x <= 462);
  assert.equal(state.elapsed, 0.05);
  assert.ok(state.items[0].y < 0);
});
