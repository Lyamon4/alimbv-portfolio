import { emitKeypressEvents } from 'node:readline';
import { stripVTControlCharacters as strip } from 'node:util';
import { createLemonRenderer } from '../tui/ascii-lemon.js';

const PAGES = ['home', 'about', 'projects', 'skills', 'links'];
const COMMANDS = ['fastfetch', 'cat about.md', 'ls projects/', 'cat skills.md', 'cat links.md'];
const RESET = '\x1b[0m';
const ENTER = '\x1b[?1049h\x1b[?25l';
const LEAVE = `${RESET}\x1b[?25h\x1b[?1049l`;
let frames;

function lemonFrames() {
  if (!frames) {
    const render = createLemonRenderer({ width: 30, height: 20 });
    frames = Array.from({ length: 48 }, (_, i) => render(0.25 + i / 48 * Math.PI * 2).split('\n'));
  }
  return frames;
}

function wrap(text, width) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = '';
  for (let word of words) {
    if (line && line.length + word.length + 1 > width) { lines.push(line); line = ''; }
    while (word.length > width) { lines.push(word.slice(0, width)); word = word.slice(width); }
    if (word) line += (line ? ' ' : '') + word;
  }
  if (line) lines.push(line);
  return lines;
}

function clip(text, width) {
  let count = 0;
  let out = '';
  for (const token of text.match(/\x1b\[[0-9;]*m|[^\x1b]/gu) || []) {
    if (token.startsWith('\x1b')) { out += token; continue; }
    if (count++ >= width) break;
    out += token;
  }
  return out;
}

export function plainPortfolio(data) {
  return [
    data.home.name,
    ...data.home.facts.map(fact => `${fact.label}: ${fact.value}`),
    '', ...data.home.paragraphs, '', 'ABOUT', ...data.about, '', 'PROJECTS',
    ...data.projects.flatMap(project => [project.name + (project.role ? ` / ${project.role}` : ''), ...project.paragraphs, project.url, '']),
    'SKILLS', ...data.skills.map(skill => `${skill.label}: ${skill.value}`),
    '', 'LINKS', ...data.links.map(link => `${link.label}: ${link.url}`),
  ].filter(line => line !== undefined).join('\n') + '\n';
}

export function createTerminalSession({ input, output, portfolio, cols = 80, rows = 24, color = true, animate = true, onExit = () => {}, onActivity = () => {} }) {
  const colors = color === 'basic'
    ? { yellow: '\x1b[33m', green: '\x1b[32m', white: '\x1b[37m', muted: '\x1b[90m' }
    : { yellow: '\x1b[38;5;186m', green: '\x1b[38;5;108m', white: '\x1b[38;5;252m', muted: '\x1b[38;5;243m' };
  const paint = (kind, text) => color ? colors[kind] + text + RESET : text;
  const state = { page: 0, offset: 0, editing: false, command: '', notice: '', cleared: false };
  let width;
  let height;
  let disposed = false;
  let blocked = false;
  let frameIndex = 0;
  let interval;

  function bodyLines() {
    const w = width - 4;
    const lines = [];
    const paragraph = text => { lines.push(...wrap(text, w).map(line => paint('white', line)), ''); };
    if (state.cleared) return [];
    if (state.page === 0) {
      const sideWidth = w >= 72 ? w - 33 : w;
      const profile = [paint('yellow', `lyam@${portfolio.home.name.replaceAll(' ', '')}`), paint('muted', '------------------')];
      for (const fact of portfolio.home.facts) {
        const factLines = wrap(`${fact.label}: ${fact.value}`, sideWidth);
        profile.push(...factLines.map((line, i) => i ? paint('white', line) : paint('yellow', `${fact.label}:`) + paint('white', line.slice(fact.label.length + 1))));
      }
      profile.push('');
      for (const text of portfolio.home.paragraphs) profile.push(...wrap(text, sideWidth).map(line => paint('white', line)), '');
      if (w >= 72) {
        const art = lemonFrames()[frameIndex % 48].map(line => {
          if (!color) return line.replace(/<[^>]+>/g, '');
          return paint('yellow', line.replaceAll('<span class="lemon-leaf">', colors.green).replaceAll('</span>', colors.yellow));
        });
        for (let i = 0; i < Math.max(art.length, profile.length); i += 1) {
          const left = art[i] || '';
          lines.push(left + ' '.repeat(Math.max(0, 33 - strip(left).length)) + (profile[i] || ''));
        }
      } else lines.push(...profile);
    } else if (state.page === 1) {
      lines.push(paint('yellow', 'About'), '');
      portfolio.about.forEach(paragraph);
    } else if (state.page === 2) {
      lines.push(paint('yellow', 'Projects'), '');
      for (const project of portfolio.projects) {
        lines.push(...wrap(project.name + (project.role ? ` / ${project.role}` : ''), w).map(line => paint('yellow', line)));
        for (const text of project.paragraphs) lines.push(...wrap(text, w).map(line => paint('white', line)));
        if (project.url) lines.push(...wrap(project.url, w).map(line => paint('muted', line)));
        lines.push('');
      }
    } else if (state.page === 3) {
      lines.push(paint('yellow', 'Skills'), '');
      for (const skill of portfolio.skills) {
        lines.push(paint('yellow', skill.label), ...wrap(skill.value, w).map(line => paint('white', line)), '');
      }
    } else {
      lines.push(paint('yellow', 'Links'), '');
      for (const link of portfolio.links) lines.push(paint('yellow', link.label), ...wrap(link.url, w).map(line => paint('white', line)), '');
    }
    return lines;
  }

  function redraw() {
    if (disposed || blocked) return;
    const screen = Array(height - 1).fill('');
    if (width < 40 || height < 12) {
      screen[0] = 'Terminal too small';
      if (height > 3) screen[2] = 'Resize or q to exit';
    } else {
      const body = bodyLines();
      const available = height - 9;
      state.offset = Math.max(0, Math.min(state.offset, Math.max(0, body.length - available)));
      screen[1] = paint('yellow', 'lyam@alimbv:~') + paint('white', '$ ' + COMMANDS[state.page]);
      body.slice(state.offset, state.offset + available).forEach((line, i) => { screen[i + 3] = line; });
      screen[height - 5] = PAGES.map((page, i) => paint(i === state.page ? 'yellow' : 'muted', `${i + 1} ${page}`)).join('   ');
      screen[height - 4] = paint('muted', body.length > available ? `up/down scroll  ${state.offset + 1}-${Math.min(body.length, state.offset + available)}/${body.length}   / command   q exit` : 'left/right sections   / command   q exit');
      screen[height - 3] = paint('muted', state.notice);
      if (state.editing) screen[height - 2] = paint('yellow', 'lyam@alimbv:~') + '$ ' + state.command.slice(-(width - 20));
    }
    const cursor = state.editing && width >= 40 && height >= 12
      ? `\x1b[${height - 1};${Math.min(width - 1, 18 + Math.min(state.command.length, width - 20))}H\x1b[?25h`
      : '\x1b[?25l';
    const frame = '\x1b[H' + screen.map(line => '  ' + clip(line, Math.max(1, width - 4)) + RESET + '\x1b[K').join('\r\n') + cursor;
    blocked = !output.write(frame);
    if (blocked) output.once('drain', drain);
  }

  function drain() { blocked = false; redraw(); }

  function resize(columns, lines) {
    width = Math.max(4, Math.min(160, Math.floor(Number(columns)) || 80));
    height = Math.max(4, Math.min(60, Math.floor(Number(lines)) || 24));
    redraw();
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    clearInterval(interval);
    input.removeListener('keypress', keypress);
    output.removeListener('drain', drain);
    output.removeListener('error', dispose);
    if (!output.destroyed && !output.writableEnded) output.write(LEAVE);
  }

  function quit() { dispose(); onExit(); }
  function select(page) {
    state.page = (page + PAGES.length) % PAGES.length;
    state.offset = 0;
    state.notice = '';
    state.cleared = false;
  }

  function command() {
    const name = state.command.trim().toLowerCase().replace(/^(?:cat|cd|ls)\s+/, '').replace(/\.md$/, '').replace(/\/$/, '');
    const page = PAGES.indexOf(name);
    state.editing = false;
    state.command = '';
    if (page >= 0) select(page);
    else if (['fastfetch', 'neofetch', '~', '..'].includes(name)) select(0);
    else if (['q', 'quit', 'exit'].includes(name)) { quit(); return; }
    else if (name === 'clear') state.cleared = true;
    else if (name === 'help' || name === '?') state.notice = '1-5 sections · arrows scroll · home/about/projects/skills/links · q exit';
    else if (name === 'resume') state.notice = 'https://www.alimbv.com/alim-bupeshev-resume.pdf';
    else if (name === 'whoami') state.notice = portfolio.home.name;
    else if (name === 'ls') state.notice = PAGES.join('   ');
    else if (name) state.notice = 'Unknown command. Type /help. This is a portfolio, not an OS shell.';
  }

  function keypress(value, key = {}) {
    if (disposed) return;
    onActivity();
    if (key.ctrl && ['c', 'd'].includes(key.name)) { quit(); return; }
    if (key.meta || key.ctrl) return;
    if (state.editing) {
      if (key.name === 'escape') { state.editing = false; state.command = ''; }
      else if (['return', 'enter'].includes(key.name)) command();
      else if (key.name === 'backspace' || key.name === 'delete') state.command = state.command.slice(0, -1);
      else if (value && !/[\x00-\x1f\x7f-\x9f]/.test(value)) state.command = (state.command + value).slice(0, 128);
    } else if (value === 'q') { quit(); return; }
    else if (/^[1-5]$/.test(value || '')) select(Number(value) - 1);
    else if (['right', 'tab'].includes(key.name)) select(state.page + 1);
    else if (key.name === 'left') select(state.page - 1);
    else if (key.name === 'up' || value === 'k') state.offset -= 1;
    else if (key.name === 'down' || value === 'j') state.offset += 1;
    else if (key.name === 'pageup') state.offset -= height - 9;
    else if (key.name === 'pagedown' || value === ' ') state.offset += height - 9;
    else if (key.name === 'home') state.offset = 0;
    else if (key.name === 'end') state.offset = Number.MAX_SAFE_INTEGER;
    else if (value === '/' || value === ':') state.editing = true;
    redraw();
  }

  output.on('error', dispose);
  output.write(ENTER);
  emitKeypressEvents(input);
  input.on('keypress', keypress);
  resize(cols, rows);
  if (animate) interval = setInterval(() => {
    if (state.page !== 0 || state.editing) return;
    frameIndex += 1;
    redraw();
  }, 160).unref();
  return { resize, dispose };
}
