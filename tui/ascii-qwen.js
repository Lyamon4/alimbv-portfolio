// Silhouette sampled from the Qwen mark supplied with the feature request.
// Keeping the three folded arms and their negative space intact matters more
// than approximating the logo with a generic star or a wordmark.
const MASK = `
                    #########
                   ###########
                  ## #########
                  ## ##########
                 ##   #########
                 ##   ##########
                ##     #########
               ##       ########################
               ##       #########################
              ##       ##########################
              ##       ###########################
             ##       ############################
             #        #############################
            ###      ###############################
    ###########     ################################
   ###       ###                                  ##
   ###        ###                                 ##
  #####       ###                                ##
  ######       ###                              ##
 #######       ###                              ##
#########       ###                            ##
#########       #################################
##########       ################################
 ##########       ################################
  #########       ####################          ##
  ##########       ##################            ##
   #########       ##################             ##
   ##########       ################              ##
    #########        ##############        #       ##
    ##########       ##############       ##       ##
     ##########       ############       ####       ##
      #########       ############       ####       ##
      ##########       ##########       ######       ##
       #########       ##########       #######       ##
       ##########       ########       ########       ##
       ##########        #######       #################
      ############       ######       #################
      #############       ####       #################
     ##############       ####       #################
    ################      ###       #################
    ################      ###       #################
    #########            ###       #################
    ########             ##        #########
     #######            ###       ##########
      #####             ##       ##########
      #####            ###       #########
       ###            ###       ##########
       ###            ###       #########
        #################      ##########
                        ##     #########
                        ##    #########
                         ##  ##########
                         ##  #########
                          ############
                          ###########
                           #########`.slice(1).split('\n');
const GLYPHS = '.,:;=+xX#@';
const TAU = Math.PI * 2;
let mesh;

function getMesh() {
  if (mesh) return mesh;
  const points = [];
  const filled = (x, y) => MASK[y]?.[x] === '#';
  const point = (x, y, z, nx, ny, nz, texture) => points.push(
    x / 28 - 1, 1 - y / 28, z, nx, ny, nz, texture,
  );
  for (let y = 0; y < 56; y += 1) {
    for (let x = 0; x < 56; x += 1) {
      if (!filled(x, y)) continue;
      for (const dx of [0.2, 0.8]) {
        for (const dy of [0.2, 0.8]) {
          const texture = ((x * 7 + y * 13) % 17) / 17;
          point(x + dx, y + dy, 0.12, 0, 0, 1, texture);
          point(x + dx, y + dy, -0.12, 0, 0, -1, texture);
        }
      }
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        if (filled(x + dx, y + dy)) continue;
        for (let step = 0; step <= 8; step += 1) {
          for (const across of [0.2, 0.8]) {
            point(x + (dx ? (dx + 1) / 2 : across), y + (dy ? (dy + 1) / 2 : across),
              -0.12 + step * 0.03, dx, -dy, 0, across);
          }
        }
      }
    }
  }
  mesh = new Float32Array(points);
  return mesh;
}

export function createQwenRenderer({width = 44, height = 28} = {}) {
  const columns = Math.max(8, Math.min(80, Math.floor(width) || 44));
  const lines = Math.max(8, Math.min(52, Math.floor(height) || 28));
  const points = getMesh();
  const depth = new Float32Array(columns * lines);
  const tones = new Uint8Array(columns * lines);
  const glyphs = Array(columns * lines);

  return function render(rotation = 0.18) {
    const angle = Number.isFinite(rotation) ? ((rotation % TAU) + TAU) % TAU : 0.18;
    const cos = Math.cos(angle), sin = Math.sin(angle);
    depth.fill(-Infinity);
    glyphs.fill(' ');
    for (let i = 0; i < points.length; i += 7) {
      const x = points[i] * cos + points[i + 2] * sin;
      const y = points[i + 1];
      const z = points[i + 2] * cos - points[i] * sin;
      const perspective = 5 / (5 - z);
      const column = Math.round((columns - 1) / 2 + x * columns * 0.43 * perspective);
      const row = Math.round((lines - 1) / 2 - y * lines * 0.43 * perspective);
      if (column < 0 || column >= columns || row < 0 || row >= lines) continue;
      const pixel = row * columns + column;
      if (z <= depth[pixel]) continue;
      depth[pixel] = z;
      const nx = points[i + 3] * cos + points[i + 5] * sin;
      const nz = points[i + 5] * cos - points[i + 3] * sin;
      const light = Math.max(0, nx * -0.35 + points[i + 4] * 0.45 + nz * 0.8);
      tones[pixel] = light > 0.62 ? 2 : light > 0.2 ? 1 : 0;
      glyphs[pixel] = GLYPHS[Math.min(GLYPHS.length - 1,
        Math.floor(2 + light * 4 + points[i + 6] * 3))];
    }
    const rows = [];
    for (let y = 0; y < lines; y += 1) {
      let row = '', tone = -1;
      for (let x = 0; x < columns; x += 1) {
        const pixel = y * columns + x;
        const nextTone = glyphs[pixel] === ' ' ? -1 : tones[pixel];
        if (nextTone !== tone) {
          if (tone !== -1) row += '</span>';
          if (nextTone !== -1) row += `<span class="qwen-shade-${nextTone}">`;
          tone = nextTone;
        }
        row += glyphs[pixel];
      }
      if (tone !== -1) row += '</span>';
      rows.push(row);
    }
    return rows.join('\n');
  };
}

export function setupAsciiQwen(element, environment) {
  const env = environment || {
    document,
    matchMedia: query => window.matchMedia(query),
    now: () => performance.now(),
    requestFrame: fn => requestAnimationFrame(fn),
    cancelFrame: id => cancelAnimationFrame(id),
  };
  const motion = env.matchMedia('(prefers-reduced-motion: reduce)');
  const draw = createQwenRenderer();
  let angle = 0.18, lastDraw = 0, frame = 0, disposed = false;
  const render = () => { element.innerHTML = draw(angle); };
  function tick(now) {
    frame = 0;
    if (disposed || !element.isConnected || env.document.hidden || motion.matches) return;
    if (now - lastDraw >= 80) {
      angle += Math.min(now - lastDraw, 120) * 0.00055;
      lastDraw = now;
      render();
    }
    frame = env.requestFrame(tick);
  }
  function updatePlayback() {
    env.cancelFrame(frame);
    frame = 0;
    if (!disposed && !env.document.hidden && !motion.matches) {
      lastDraw = env.now();
      frame = env.requestFrame(tick);
    }
  }
  render();
  updatePlayback();
  env.document.addEventListener('visibilitychange', updatePlayback);
  motion.addEventListener('change', updatePlayback);
  return () => {
    disposed = true;
    env.cancelFrame(frame);
    env.document.removeEventListener('visibilitychange', updatePlayback);
    motion.removeEventListener('change', updatePlayback);
  };
}
