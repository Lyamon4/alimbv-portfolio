import { createGame, startGame, stepGame, togglePause, WIDTH, HEIGHT, FLOOR } from './lemon-engine.js';

const RECORD_KEY = 'alimbv:lemon-drop:best';
const PALETTE = {
  y: '#e4d585', Y: '#fff0ad', o: '#a68c48', g: '#739c61', G: '#a2c780',
  b: '#cd7780', B: '#f0a0a4', w: '#e5e5d7', t: '#79b5aa', T: '#a8d9c9', d: '#344942',
};
const FRUIT = [
  '      gg  ', '    gGGg  ', '    yg    ', '  yyyyyo  ', ' yYYyyyyo ', ' yYyyyyyo ',
  'yyyyyyyyo ', ' yyyyyyo  ', '  yyyyo   ', '   yo     ',
];
const BUG = [
  ' b     b ', '  b   b  ', '  bbbbb  ', ' bBbbbBb ', 'bbbbbbbbb', ' bbbbbbb ', 'bb bbb bb', 'b  bbb  b', '  b   b  ',
];
const BOT = [
  '      GG        ', '      g         ', '   tttttttt     ', '  tTTTTTTTTt    ',
  '  tTddTddTTt    ', '  tTTTTTTTTt    ', '   tttttttt     ', ' yyyyyyyyyyyy   ',
  ' yooyooyooyyo   ', '  yoooyooyyo    ', '   oooooooo     ', '    dd  dd      ',
];

function sprite(ctx, rows, x, y, scale = 1, gold = false) {
  rows.forEach((row, dy) => [...row].forEach((color, dx) => {
    if (!PALETTE[color]) return;
    ctx.fillStyle = gold && color === 'y' ? '#fff2bb' : PALETTE[color];
    ctx.fillRect(Math.round(x) + dx * scale, Math.round(y) + dy * scale, scale, scale);
  }));
}

function readRecord() {
  try { return Number(localStorage.getItem(RECORD_KEY)) || 0; } catch { return 0; }
}

export function mountLemonGame(container, { onExit }) {
  const state = createGame(readRecord());
  const listeners = new AbortController();
  const { signal } = listeners;
  container.innerHTML = `
    <section class="lemon-game" tabindex="-1" aria-label="Lemon Drop secret arcade">
      <header class="arcade-hud">
        <h1>lemon drop<span> / hidden arcade</span></h1>
        <div class="arcade-counters"><span>score <b data-score>00000</b></span><span>best <b data-best>00000</b></span><span data-hearts aria-label="3 lives">♥ ♥ ♥</span></div>
      </header>
      <div class="arcade-stage">
        <canvas width="480" height="240" aria-label="Move the little robot left and right to catch lemons and avoid pink bugs. Use arrow keys, A and D, or drag on the game." role="img"></canvas>
        <div class="arcade-overlay">
          <span class="arcade-unlocked">a little secret, just for you.</span>
          <h2>LEMON DROP</h2>
          <p data-summary>catch the lemons. dodge the bugs.</p>
          <button type="button" class="arcade-play">[ press enter to play ]</button>
        </div>
        <div class="arcade-combo" aria-hidden="true"></div>
      </div>
      <footer class="arcade-footer">
        <span class="arcade-key-help">← → / a d <span>move</span> · p <span>pause</span></span>
        <span class="arcade-touch-help">drag to move · catch yellow, avoid pink</span>
        <div class="arcade-actions"><button type="button" data-pause aria-label="Pause game">pause</button><button type="button" data-exit>esc / exit</button></div>
      </footer>
      <p class="sr-only" data-announcement role="status" aria-live="polite"></p>
    </section>`;

  const root = container.querySelector('.lemon-game');
  const canvas = root.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const overlay = root.querySelector('.arcade-overlay');
  const heading = root.querySelector('h2');
  const summary = root.querySelector('[data-summary]');
  const play = root.querySelector('.arcade-play');
  const pause = root.querySelector('[data-pause]');
  const score = root.querySelector('[data-score]');
  const best = root.querySelector('[data-best]');
  const hearts = root.querySelector('[data-hearts]');
  const combo = root.querySelector('.arcade-combo');
  const announcement = root.querySelector('[data-announcement]');
  const stage = root.querySelector('.arcade-stage');
  const hud = root.querySelector('.arcade-hud');
  const footer = root.querySelector('.arcade-footer');
  const keys = new Set();
  const particles = [];
  let pointerX = null;
  let pointerId = null;
  let previousMode;
  let previousHud = '';
  let last = performance.now();
  let frameId;
  let savedBest = state.best;
  let disposed = false;

  ctx.imageSmoothingEnabled = false;
  root.focus({ preventScroll: true });
  const resize = new ResizeObserver(() => {
    const availableHeight = root.clientHeight - hud.offsetHeight - footer.offsetHeight;
    stage.style.width = `${Math.floor(Math.min(root.clientWidth, Math.max(100, availableHeight) * 2))}px`;
  });
  resize.observe(root);

  function saveRecord() {
    if (state.best <= savedBest) return;
    savedBest = state.best;
    try { localStorage.setItem(RECORD_KEY, String(state.best)); } catch { /* Private browsing can disable storage. */ }
  }

  function syncHud() {
    const hudState = `${state.score}/${state.best}/${state.lives}/${state.combo}/${state.mode}`;
    if (hudState === previousHud) return;
    previousHud = hudState;
    score.textContent = String(state.score).padStart(5, '0');
    best.textContent = String(state.best).padStart(5, '0');
    hearts.textContent = Array.from({ length: 3 }, (_, i) => i < state.lives ? '♥' : '♡').join(' ');
    hearts.setAttribute('aria-label', `${state.lives} lives`);
    combo.textContent = state.combo >= 5 ? `${state.combo} catch streak ×${1 + Math.min(30, Math.floor(state.combo / 5) * 5) / 10}` : '';
    pause.textContent = state.mode === 'paused' ? 'resume' : 'pause';
    pause.setAttribute('aria-label', state.mode === 'paused' ? 'Resume game' : 'Pause game');
    pause.disabled = state.mode === 'ready' || state.mode === 'over';
    if (previousMode === state.mode) return;
    previousMode = state.mode;
    root.dataset.state = state.mode;
    overlay.hidden = state.mode === 'playing';
    if (state.mode === 'ready') return;
    root.querySelector('.arcade-unlocked').textContent = state.mode === 'paused' ? 'take your time.' : 'one more run?';
    if (state.mode === 'paused') {
      heading.textContent = 'PAUSED';
      summary.textContent = 'your lemons can wait.';
      play.textContent = '[ resume ]';
    } else if (state.mode === 'over') {
      saveRecord();
      heading.textContent = state.score > 0 && state.score === state.best ? 'NEW BEST!' : 'GAME OVER';
      summary.textContent = `${state.score} points · ${Math.floor(state.elapsed)} seconds survived`;
      play.textContent = '[ enter / try again ]';
      announcement.textContent = `Game over. ${state.score} points. Best ${state.best}. Press Enter to play again or Escape to return.`;
    } else {
      announcement.textContent = 'Game started. Move with left and right arrows. Catch lemons and avoid bugs.';
    }
  }

  function playOrResume() {
    keys.clear();
    pointerX = null;
    if (state.mode === 'paused') togglePause(state);
    else if (state.mode !== 'playing') { startGame(state); particles.length = 0; }
    root.focus({ preventScroll: true });
    syncHud();
  }

  function pauseGame() {
    keys.clear();
    pointerX = null;
    togglePause(state);
    syncHud();
  }

  play.addEventListener('click', playOrResume, { signal });
  pause.addEventListener('click', pauseGame, { signal });
  root.querySelector('[data-exit]').addEventListener('click', onExit, { signal });

  document.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    if (event.target instanceof HTMLElement && event.target.matches('input, textarea, select')) return;
    const key = event.key.toLowerCase();
    if (['arrowleft', 'arrowright', 'a', 'd'].includes(key)) {
      event.preventDefault();
      keys.add(key);
      pointerX = null;
    } else if (['enter', ' '].includes(key) && state.mode !== 'playing' && !(event.target instanceof HTMLButtonElement)) {
      event.preventDefault();
      playOrResume();
    } else if (key === 'p' && !event.repeat) {
      event.preventDefault();
      pauseGame();
    } else if (key === 'r' && state.mode === 'over') playOrResume();
  }, { signal });
  document.addEventListener('keyup', event => keys.delete(event.key.toLowerCase()), { signal });

  function trackPointer(event) {
    const rect = canvas.getBoundingClientRect();
    pointerX = (event.clientX - rect.left) / rect.width * WIDTH;
  }
  canvas.addEventListener('pointerdown', event => {
    if (state.mode !== 'playing') return;
    event.preventDefault();
    pointerId = event.pointerId;
    canvas.setPointerCapture(pointerId);
    trackPointer(event);
  }, { signal });
  canvas.addEventListener('pointermove', event => {
    if (event.pointerType === 'mouse' || event.pointerId === pointerId) trackPointer(event);
  }, { signal });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(name, () => { pointerId = null; }, { signal });
  }
  function suspend() {
    if (state.mode === 'playing') pauseGame();
    keys.clear();
    saveRecord();
  }
  window.addEventListener('blur', suspend, { signal });
  document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(); }, { signal });

  function drawBackground(time) {
    ctx.fillStyle = '#080d10';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    // Fixed seeded positions keep the night sky quiet, not random every frame.
    for (let i = 0; i < 35; i += 1) {
      ctx.fillStyle = i % 4 ? '#26312f' : '#64715b';
      ctx.fillRect((i * 71 + 29) % WIDTH, (i * 43 + 19) % 170, 1, 1);
    }
    ctx.fillStyle = '#111c1c';
    for (let i = 0; i < 24; i += 1) {
      const h = 12 + (i * 31) % 41;
      ctx.fillRect(i * 22 - 4, FLOOR - h, 18, h);
      ctx.fillStyle = '#263530';
      ctx.fillRect(i * 22 + 2, FLOOR - h + 5, 2, 2);
      ctx.fillStyle = '#111c1c';
    }
    ctx.fillStyle = '#344339';
    ctx.fillRect(0, FLOOR, WIDTH, 1);
    ctx.fillStyle = '#0e1716';
    ctx.fillRect(0, FLOOR + 1, WIDTH, HEIGHT - FLOOR);
    ctx.fillStyle = '#25342c';
    for (let x = 5; x < WIDTH; x += 17) ctx.fillRect(x, FLOOR + 7 + x % 3, 3, 1);
    if (state.mode === 'ready') {
      sprite(ctx, FRUIT, 67, 60 + Math.sin(time / 600) * 4, 2);
      sprite(ctx, BUG, 385, 105 + Math.sin(time / 800) * 3, 2);
      sprite(ctx, FRUIT, 348, 25, 1, true);
    }
  }

  function draw(time, dt) {
    drawBackground(time);
    for (const item of state.items) {
      if (item.kind === 'gold') {
        ctx.fillStyle = '#675d37';
        ctx.fillRect(Math.round(item.x) - 8, Math.round(item.y), 2, 1);
        ctx.fillRect(Math.round(item.x) + 7, Math.round(item.y) - 4, 1, 3);
      }
      sprite(ctx, item.kind === 'bug' ? BUG : FRUIT, item.x - 5, item.y - 5, 1, item.kind === 'gold');
    }
    const blink = state.mode === 'playing' && state.invulnerable > 0 && Math.floor(time / 90) % 2;
    if (!blink) sprite(ctx, BOT, state.playerX - 16, FLOOR - 24, 2);
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      if (state.mode === 'playing') { p.life -= dt; p.x += p.dx * dt; p.y += p.dy * dt; p.dy += 80 * dt; }
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.min(1, p.life * 3);
      ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, 2);
    }
    ctx.globalAlpha = 1;
  }

  function frame(time) {
    if (disposed) return;
    const dt = Math.min(0.05, Math.max(0, (time - last) / 1000));
    last = time;
    const axis = Number(keys.has('arrowright') || keys.has('d')) - Number(keys.has('arrowleft') || keys.has('a'));
    stepGame(state, dt, { axis, targetX: pointerX });
    for (const event of state.events) {
      for (let i = 0; i < 10; i += 1) particles.push({
        x: event.x, y: event.y, dx: (Math.random() - 0.5) * 80, dy: -20 - Math.random() * 55,
        life: 0.3 + Math.random() * 0.3, color: event.type === 'hit' ? '#cd7780' : event.gold ? '#fff2bb' : '#d6ca7b',
      });
    }
    syncHud();
    draw(time, dt);
    frameId = requestAnimationFrame(frame);
  }

  syncHud();
  frameId = requestAnimationFrame(frame);
  return () => {
    disposed = true;
    saveRecord();
    listeners.abort();
    resize.disconnect();
    cancelAnimationFrame(frameId);
    keys.clear();
  };
}
