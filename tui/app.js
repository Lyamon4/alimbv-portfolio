import { setupAsciiLemon } from './ascii-lemon.js';
import { decodeText } from './text-decode.js';

const pages = ['home', 'about', 'projects', 'skills', 'essays', 'links'];
const terminal = document.querySelector('.terminal');
const navigation = document.querySelector('.navigation');
const view = document.querySelector('#view');
const input = document.querySelector('#command');
const response = document.querySelector('#response');
const executed = document.querySelector('#executed-command');
const executedLine = document.querySelector('#executed-line');
const commands = {home: 'fastfetch', about: 'cat about.md', projects: 'ls projects/', skills: 'cat skills.md', essays: 'ls essays/', links: 'cat links.md', help: 'help'};
let current = 'home';
let lastPage = 'home';
const commandHistory = [];
let historyPosition = 0;
let stopArt = () => {};
let stopDecode = () => {};
let stopGame = () => {};
let gameGeneration = 0;
let shellDecoded = false;
let bootGeneration = 0;
let booting = true;

function message(text) {
  response.textContent = text;
  response.hidden = !text;
}

function finishBoot() {
  bootGeneration += 1;
  booting = false;
  terminal.classList.remove('is-booting');
  navigation.hidden = false;
}

function openPage(name, updateHash = true, command = commands[name]) {
  if (!pages.includes(name) && name !== 'help') return false;
  gameGeneration += 1;
  stopGame();
  stopGame = () => {};
  terminal.classList.remove('is-gaming');
  delete document.documentElement.dataset.theme;
  stopDecode();
  finishBoot();
  stopArt();
  stopArt = () => {};
  if (pages.includes(name)) lastPage = name;
  current = name;
  const template = document.querySelector('#page-' + name);
  view.replaceChildren(template.content.cloneNode(true));
  view.scrollTop = 0;
  view.setAttribute('aria-label', name.charAt(0).toUpperCase() + name.slice(1));
  executedLine.hidden = false;
  executed.textContent = command;
  document.querySelectorAll('[data-view]').forEach(link => {
    if (link.dataset.view === name) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  document.title = name === 'home'
    ? 'Alim Bupeshev | Terminal'
    : name.charAt(0).toUpperCase() + name.slice(1) + ' | Alim Bupeshev';
  if (updateHash) history.replaceState(null, '', '#' + name);
  message('');
  if (name === 'home') stopArt = setupAsciiLemon(view.querySelector('.ascii-lemon'));
  stopDecode = decodeText(shellDecoded ? view : document.querySelector('.terminal-window'));
  shellDecoded = true;
  return true;
}

async function openQwen(raw) {
  const generation = ++gameGeneration;
  stopGame();
  stopGame = () => {};
  stopDecode();
  stopArt();
  stopArt = () => {};
  finishBoot();
  current = 'qwen';
  terminal.classList.remove('is-gaming');
  document.documentElement.dataset.theme = 'qwen';
  view.replaceChildren(document.querySelector('#page-qwen').content.cloneNode(true));
  view.scrollTop = 0;
  view.setAttribute('aria-label', 'A thank you to Qwen');
  executedLine.hidden = false;
  executed.textContent = raw;
  document.title = 'Thank you, Qwen | Alim Bupeshev';
  document.querySelectorAll('[data-view]').forEach(link => link.removeAttribute('aria-current'));
  message('');
  stopDecode = decodeText(view);
  try {
    const { setupAsciiQwen } = await import('./ascii-qwen.js');
    if (generation !== gameGeneration) return;
    stopArt = setupAsciiQwen(view.querySelector('.ascii-qwen'));
  } catch {
    if (generation !== gameGeneration) return;
    openPage(lastPage);
    message('Could not load Qwen. Try qwen again.');
  }
}

async function openGame(raw) {
  const generation = ++gameGeneration;
  stopGame();
  stopGame = () => {};
  stopDecode();
  stopArt();
  stopArt = () => {};
  finishBoot();
  delete document.documentElement.dataset.theme;
  current = 'game';
  input.blur();
  terminal.classList.add('is-gaming');
  view.replaceChildren();
  view.setAttribute('aria-label', 'Secret arcade');
  executedLine.hidden = false;
  executed.textContent = raw;
  document.title = 'Lemon Drop | Alim Bupeshev';
  message('');
  document.querySelectorAll('[data-view]').forEach(link => link.removeAttribute('aria-current'));
  try {
    const { mountLemonGame } = await import('./lemon-game.js');
    if (generation !== gameGeneration) return;
    stopGame = mountLemonGame(view, { onExit: () => openPage(lastPage) });
  } catch {
    if (generation !== gameGeneration) return;
    openPage(lastPage);
    message('Could not load the arcade. Try lemon again.');
  }
}

document.querySelectorAll('[data-view]').forEach(link => {
  link.addEventListener('click', event => {
    event.preventDefault();
    openPage(link.dataset.view);
    input.blur();
  });
});

document.querySelector('#command-form').addEventListener('submit', event => {
  event.preventDefault();
  const raw = input.value.trim();
  if (!raw) return;
  if (booting) openPage('home', false);
  commandHistory.push(raw);
  historyPosition = commandHistory.length;
  input.value = '';

  const command = raw.toLowerCase().replace(/^(cd|cat|ls)\s+/, '').replace(/^\.?\//, '').replace(/\/$/, '').replace(/\.md$/, '');
  if (command === 'qwen') { void openQwen(raw); return; }
  if (command === 'lemon' || command === 'sudo lemon') { void openGame(raw); return; }
  if (openPage(command, true, raw)) return;
  if (['fastfetch', 'neofetch', '~', '..'].includes(command)) { openPage('home', true, raw); return; }
  if (command === '?') { openPage('help'); return; }
  if (command === 'clear') {
    gameGeneration += 1;
    stopGame();
    stopGame = () => {};
    terminal.classList.remove('is-gaming');
    delete document.documentElement.dataset.theme;
    stopDecode();
    stopArt();
    stopArt = () => {};
    view.replaceChildren();
    executedLine.hidden = true;
    message('');
    return;
  }
  if (command === 'exit') { window.location.href = '/'; return; }
  if (command === 'whoami') { message('Alim Bupeshev, 14. Developer & entrepreneur from Kazakhstan.'); return; }
  if (command === 'ls') { message('home   about   projects   skills   essays   links'); return; }
  if (command === 'email') {
    message('wifiskeleton300@gmail.com');
    window.location.href = 'mailto:wifiskeleton300@gmail.com';
    return;
  }
  if (command === 'resume') {
    const link = document.createElement('a');
    link.href = '/alim-bupeshev-resume.pdf';
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.click();
    message('Opening resume.');
    return;
  }
  message('Command not found: ' + raw.slice(0, 80) + '. Type help.');
});

input.addEventListener('input', () => { if (booting) bootGeneration += 1; });

input.addEventListener('keydown', event => {
  if (booting) bootGeneration += 1;
  if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
    event.preventDefault();
    historyPosition = Math.min(commandHistory.length, Math.max(0, historyPosition + (event.key === 'ArrowUp' ? -1 : 1)));
    input.value = commandHistory[historyPosition] || '';
    input.setSelectionRange(input.value.length, input.value.length);
  } else if (event.key === 'Tab' && input.value.trim()) {
    const possibilities = ['fastfetch', 'neofetch', 'home', 'about', 'projects', 'skills', 'essays', 'links', 'help', 'whoami', 'clear', 'exit', 'resume', 'email', 'ls'];
    const matches = possibilities.filter(command => command.startsWith(input.value.trim().toLowerCase()));
    if (matches.length === 1) {
      event.preventDefault();
      input.value = matches[0];
    }
  }
});

document.addEventListener('keydown', event => {
  if (event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return;
  const editing = event.target instanceof HTMLElement && (event.target.matches('input, textarea, select') || event.target.isContentEditable);
  if (event.key === 'Escape') {
    if (current === 'help' || current === 'game' || current === 'qwen') openPage(lastPage);
    input.blur();
    return;
  }
  if (current === 'game') return;
  if (editing) return;
  if (/^[1-6]$/.test(event.key)) {
    event.preventDefault();
    openPage(pages[Number(event.key) - 1]);
  } else if (event.key === '/') {
    event.preventDefault();
    input.focus();
  } else if (event.key === '?') {
    event.preventDefault();
    openPage('help');
  }
});

window.addEventListener('hashchange', () => {
  const name = location.hash.slice(1) || 'home';
  openPage(name === 'help' || pages.includes(name) ? name : 'home', false);
});
const initialPage = location.hash.slice(1);
const startPage = initialPage === 'help' || pages.includes(initialPage) ? initialPage : 'home';

async function startTerminal() {
  const finePointer = window.matchMedia('(pointer: fine)').matches;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    openPage(startPage, false);
    return;
  }
  const generation = bootGeneration;
  const command = commands[startPage];
  if (finePointer) input.focus({preventScroll: true});
  await new Promise(resolve => setTimeout(resolve, 180));
  for (const character of command) {
    if (generation !== bootGeneration) return;
    input.value += character;
    input.setSelectionRange(input.value.length, input.value.length);
    await new Promise(resolve => setTimeout(resolve, 65));
  }
  await new Promise(resolve => setTimeout(resolve, 160));
  if (generation !== bootGeneration) return;
  input.value = '';
  openPage(startPage, false, command);
}

void startTerminal();

if (import.meta.hot) import.meta.hot.dispose(() => { bootGeneration += 1; gameGeneration += 1; stopArt(); stopDecode(); stopGame(); delete document.documentElement.dataset.theme; });
