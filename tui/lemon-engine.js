export const WIDTH = 480;
export const HEIGHT = 240;
export const FLOOR = 216;

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function createGame(best = 0) {
  return {
    mode: 'ready', playerX: WIDTH / 2, lives: 3, score: 0,
    best: Number.isFinite(best) ? clamp(Math.floor(best), 0, 9999999) : 0,
    combo: 0, elapsed: 0, spawnIn: 0.45, invulnerable: 0,
    items: [], events: [],
  };
}

export function startGame(state) {
  Object.assign(state, createGame(Math.max(state.best, state.score)), { mode: 'playing' });
}

export function togglePause(state) {
  if (state.mode === 'playing') state.mode = 'paused';
  else if (state.mode === 'paused') state.mode = 'playing';
}

export function stepGame(state, seconds, input = {}, random = Math.random) {
  state.events = [];
  if (state.mode !== 'playing') return;
  const dt = clamp(Number.isFinite(seconds) ? seconds : 0, 0, 0.05);
  state.elapsed += dt;
  state.invulnerable = Math.max(0, state.invulnerable - dt);
  state.playerX = clamp(
    Number.isFinite(input.targetX) ? input.targetX : state.playerX + clamp(input.axis || 0, -1, 1) * 230 * dt,
    16, WIDTH - 16,
  );

  state.spawnIn -= dt;
  if (state.spawnIn <= 0) {
    const roll = random();
    const kind = roll < 0.25 ? 'bug' : roll > 0.94 ? 'gold' : 'lemon';
    state.items.push({
      x: 18 + random() * (WIDTH - 36), y: -12, kind,
      speed: 56 + Math.min(105, state.elapsed * 1.7) + (kind === 'gold' ? 15 : 0),
    });
    state.spawnIn = Math.max(0.24, 0.7 - state.elapsed * 0.005) + random() * 0.16;
  }

  state.items = state.items.filter(item => {
    item.y += item.speed * dt;
    const caught = Math.abs(item.x - state.playerX) < 19 && item.y >= FLOOR - 18 && item.y <= FLOOR + 4;
    if (caught) {
      if (item.kind === 'bug') {
        if (state.invulnerable <= 0) {
          state.lives -= 1;
          state.combo = 0;
          state.invulnerable = 1.1;
          state.events.push({ type: 'hit', x: item.x, y: item.y });
          if (!state.lives) state.mode = 'over';
        }
      } else if (state.mode === 'playing') {
        state.combo += 1;
        const points = item.kind === 'gold' ? 50 : 10 + Math.min(30, Math.floor(state.combo / 5) * 5);
        state.score += points;
        state.best = Math.max(state.best, state.score);
        state.events.push({ type: 'catch', x: item.x, y: item.y, points, gold: item.kind === 'gold' });
      }
      return false;
    }
    if (item.y > HEIGHT + 10) {
      if (item.kind !== 'bug') state.combo = 0;
      return false;
    }
    return true;
  });
}
