const WIDTH = 40;
const HEIGHT = 26;
const GLYPHS = '.,:;~-+iox*';
let cachedMesh;

function lemonPoint(latitude, longitude) {
  const along = Math.cos(latitude);
  const radius = 0.94 * Math.sin(latitude) * (1 - 0.1 * along ** 2);
  const tip = 0.13 * Math.sign(along) * Math.exp(-((Math.sin(latitude) / 0.28) ** 2));
  return [radius * Math.cos(longitude), 1.12 * along + tip, radius * Math.sin(longitude) * 0.9];
}

function getMesh() {
  if (cachedMesh) return cachedMesh;
  const points = [];
  for (let i = 1; i < 100; i += 1) {
    const latitude = i / 100 * Math.PI;
    for (let j = 0; j < 150; j += 1) {
      const longitude = j / 150 * Math.PI * 2;
      const point = lemonPoint(latitude, longitude);
      const u = lemonPoint(latitude + 0.002, longitude).map((value, axis) => value - point[axis]);
      const v = lemonPoint(latitude, longitude + 0.002).map((value, axis) => value - point[axis]);
      const normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const length = Math.hypot(...normal) || 1;
      const direction = normal.reduce((sum, value, axis) => sum + value * point[axis], 0) < 0 ? -1 : 1;
      const texture = 0.5 + Math.sin(longitude * 11 + latitude * 7) * Math.cos(latitude * 19 - longitude * 4) * 0.5;
      points.push(...point, ...normal.map(value => value / length * direction), 0, texture);
    }
  }
  points.push(...lemonPoint(0, 0), 0, 1, 0, 0, 0.5);
  points.push(...lemonPoint(Math.PI, 0), 0, -1, 0, 0, 0.5);

  // The stem is attached to the upper lemon tip.
  for (let i = 0; i <= 22; i += 1) {
    const t = i / 22;
    for (let j = 0; j < 18; j += 1) {
      const angle = j / 18 * Math.PI * 2;
      points.push(0.08 * t + Math.cos(angle) * 0.035, 1.19 + t * 0.36,
        Math.sin(angle) * 0.035, Math.cos(angle), 0, Math.sin(angle), 1, 0.6);
    }
  }

  // Broad green leaf, visible above the body while it rotates.
  for (let i = 0; i <= 42; i += 1) {
    const t = i / 42;
    for (let j = -13; j <= 13; j += 1) {
      const across = j / 13 * Math.sin(t * Math.PI) * 0.46;
      points.push(0.08 + t * 0.72 - across * 0.45, 1.43 + t * 0.22 + across * 0.9,
        across * 0.25 + Math.sin(t * Math.PI) * 0.14, -0.1, 0.2, 0.98, 2, 1 - Math.abs(j / 13));
    }
  }
  cachedMesh = new Float32Array(points);
  return cachedMesh;
}

export function createLemonRenderer({ width = WIDTH, height = HEIGHT } = {}) {
  const columns = Math.max(8, Math.min(80, Math.floor(width) || WIDTH));
  const lines = Math.max(8, Math.min(52, Math.floor(height) || HEIGHT));
  const mesh = getMesh();
  const depth = new Float32Array(columns * lines);
  const shades = new Float32Array(columns * lines);
  const textures = new Float32Array(columns * lines);
  const materials = new Uint8Array(columns * lines);

  return function render(angle = 0.25) {
    depth.fill(-Infinity);
    shades.fill(0);
    materials.fill(0);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const tilt = -35 * Math.PI / 180;
    const cosTilt = Math.cos(tilt);
    const sinTilt = Math.sin(tilt);

    for (let index = 0; index < mesh.length; index += 8) {
      const rx = mesh[index] * cos + mesh[index + 2] * sin;
      const ry = mesh[index + 1];
      const z = mesh[index + 2] * cos - mesh[index] * sin;
      const x = rx * cosTilt - ry * sinTilt;
      const y = rx * sinTilt + ry * cosTilt;
      const perspective = 5 / (5 - z);
      const column = Math.round(columns * 0.375 + x * 14.1 * (columns / WIDTH) * perspective);
      const row = Math.round(lines * 0.6 - y * 7.3 * (lines / HEIGHT) * perspective);
      if (column < 0 || column >= columns || row < 0 || row >= lines) continue;
      const pixel = row * columns + column;
      if (z <= depth[pixel]) continue;
      depth[pixel] = z;
      const nx = mesh[index + 3] * cos + mesh[index + 5] * sin;
      const ny = mesh[index + 4];
      const nz = mesh[index + 5] * cos - mesh[index + 3] * sin;
      shades[pixel] = Math.max(0, nx * -0.35 + ny * 0.5 + nz * 0.78);
      materials[pixel] = mesh[index + 6];
      textures[pixel] = mesh[index + 7];
    }

    const filled = (x, y, material) => x >= 0 && x < columns && y >= 0 && y < lines
      && depth[y * columns + x] !== -Infinity && materials[y * columns + x] === material;
    const rows = [];
    for (let y = 0; y < lines; y += 1) {
      let row = '';
      let leafRun = false;
      for (let x = 0; x < columns; x += 1) {
        const pixel = y * columns + x;
        const visible = depth[pixel] !== -Infinity;
        const leaf = visible && materials[pixel] > 0;
        if (leaf !== leafRun) {
          row += leaf ? '<span class="lemon-leaf">' : '</span>';
          leafRun = leaf;
        }
        if (!visible) { row += ' '; continue; }
        const material = materials[pixel];
        const top = !filled(x, y - 1, material);
        const bottom = !filled(x, y + 1, material);
        const left = !filled(x - 1, y, material);
        const right = !filled(x + 1, y, material);
        if (!leaf && bottom) row += left && !right ? '\\' : right && !left ? '/' : '_';
        else if (top && left) row += '/';
        else if (top && right) row += '.';
        else if (bottom && right) row += '/';
        else if (bottom && left) row += '\\';
        else if (top) row += '.';
        else if (bottom) row += "'";
        else if (left) row += '(';
        else if (right) row += ')';
        else if (leaf) row += textures[pixel] > 0.8 ? '/' : textures[pixel] > 0.35 ? ':' : '.';
        else {
          const texture = textures[pixel];
          if (texture < 0.22) row += ' ';
          else {
            const value = Math.max(0, Math.min(1, shades[pixel] * 0.63 + texture * 0.37));
            row += GLYPHS[Math.round(value * (GLYPHS.length - 1))];
          }
        }
      }
      if (leafRun) row += '</span>';
      rows.push(row);
    }
    return rows.join('\n').trimEnd();
  };
}

export function setupAsciiLemon(element) {
  const renderFrame = createLemonRenderer();
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let animation = 0;
  let disposed = false;
  let lastDraw = 0;
  let angle = 0.25;
  const render = () => { element.innerHTML = renderFrame(angle); };

  function tick(now) {
    animation = 0;
    if (disposed || !element.isConnected || document.hidden || reduceMotion.matches) return;
    if (now - lastDraw >= 80) {
      angle += Math.min(now - lastDraw, 120) * 0.0006;
      lastDraw = now;
      render();
    }
    animation = requestAnimationFrame(tick);
  }

  function updatePlayback() {
    cancelAnimationFrame(animation);
    animation = 0;
    if (!disposed && !document.hidden && !reduceMotion.matches) {
      lastDraw = performance.now();
      animation = requestAnimationFrame(tick);
    }
  }

  render();
  updatePlayback();
  document.addEventListener('visibilitychange', updatePlayback);
  reduceMotion.addEventListener('change', updatePlayback);

  return () => {
    disposed = true;
    cancelAnimationFrame(animation);
    document.removeEventListener('visibilitychange', updatePlayback);
    reduceMotion.removeEventListener('change', updatePlayback);
  };
}
