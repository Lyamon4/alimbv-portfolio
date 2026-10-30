import assert from 'node:assert/strict';
import { PassThrough, Writable } from 'node:stream';
import { stripVTControlCharacters as plain } from 'node:util';
import test from 'node:test';

let app = {};
try { app = await import('../app.mjs'); } catch (error) { if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error; }
const fixture = {
  home: { name: 'Alim Bupeshev', facts: [{ label: 'Role', value: 'developer' }], paragraphs: ['I build AI products.'] },
  about: ['I started coding at 12.'],
  projects: Array.from({ length: 12 }, (_, i) => ({ name: `Project ${i}`, role: 'Creator', paragraphs: ['An independent software project.'], url: '' })),
  skills: [{ label: 'languages', value: 'Python, C++, Rust' }],
  links: [{ label: 'github', url: 'https://github.com/Lyamon4', value: '@Lyamon4' }],
};

function setup(t, options = {}) {
  assert.equal(typeof app.createTerminalSession, 'function');
  const input = new PassThrough();
  const output = new PassThrough();
  let text = '';
  output.on('data', chunk => { text += chunk; });
  let exits = 0;
  const session = app.createTerminalSession({ input, output, portfolio: fixture, cols: 100, rows: 30, animate: false, onExit: () => { exits += 1; }, ...options });
  t.after(() => session.dispose());
  return { input, output, session, get text() { return plain(text); }, get raw() { return text; }, get exits() { return exits; }, clear() { text = ''; } };
}

test('real stream keyboard navigation selects all sections and accepts internal commands', t => {
  const ui = setup(t);
  assert.match(ui.text, /AlimBupeshev/);
  ui.clear(); ui.input.write('2');
  assert.match(ui.text, /I started coding at 12/);
  ui.clear(); ui.input.write('4');
  assert.match(ui.text, /Python, C\+\+, Rust/);
  ui.clear(); ui.input.write('/links\r');
  assert.match(ui.text, /https:\/\/github.com\/Lyamon4/);
});

test('fragmented arrow sequences navigate; pasted shell commands never execute', t => {
  const ui = setup(t);
  ui.clear(); ui.input.write('\x1b['); ui.input.write('C');
  assert.match(ui.text, /I started coding at 12/);
  ui.clear(); ui.input.write('/touch /tmp/not-a-shell\r');
  assert.match(ui.text, /Unknown command/);
  assert.doesNotMatch(ui.text, /Permission denied|command not found:/);
});

test('small terminals are bounded and long project content can be scrolled to the end', t => {
  const ui = setup(t, { cols: 48, rows: 18 });
  ui.input.write('3');
  ui.clear(); ui.input.write('\x1b[F');
  assert.match(ui.text, /Project 11/);
  for (const line of ui.text.split(/\r?\n/)) assert.ok([...line].length < 48, `overflow: ${line}`);
  ui.clear(); ui.session.resize(20, 8);
  assert.match(ui.text, /terminal/i);
});

test('quit restores terminal modes exactly once and detaches keyboard listeners', t => {
  const ui = setup(t);
  ui.clear(); ui.input.write('q');
  assert.equal(ui.exits, 1);
  assert.match(ui.raw, /\x1b\[\?25h/);
  assert.match(ui.raw, /\x1b\[\?1049l/);
  assert.equal(ui.input.listenerCount('keypress'), 0);
  ui.session.dispose();
  assert.equal(ui.exits, 1);
});

test('plain output contains every section without ANSI or HTML', () => {
  assert.equal(typeof app.plainPortfolio, 'function');
  const text = app.plainPortfolio(fixture);
  for (const value of ['Alim Bupeshev', 'I started coding at 12.', 'Project 11', 'Python, C++, Rust', 'https://github.com/Lyamon4']) assert.ok(text.includes(value));
  assert.equal(plain(text), text);
  assert.doesNotMatch(text, /<template|<span/);
});

test('command entry uses the actual cursor immediately after the typed text', t => {
  const ui = setup(t);
  ui.clear(); ui.input.write('/a');
  assert.ok(ui.raw.endsWith('\x1b[29;19H\x1b[?25h'));
});

test('a slow terminal cannot build an unbounded render queue', t => {
  assert.equal(typeof app.createTerminalSession, 'function');
  const input = new PassThrough();
  const output = new Writable({ highWaterMark: 32, write(_chunk, _encoding, _done) {} });
  const session = app.createTerminalSession({ input, output, portfolio: fixture, cols: 100, rows: 30, animate: false });
  t.after(() => { session.dispose(); output.destroy(); });
  for (let i = 0; i < 200; i += 1) input.write('23');
  assert.ok(output.writableLength < 12000, `queued ${output.writableLength} bytes`);
});
