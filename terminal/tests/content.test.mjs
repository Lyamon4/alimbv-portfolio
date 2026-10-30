import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import test from 'node:test';

let content = {};
try { content = await import('../content.mjs'); } catch (error) { if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error; }
const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');

test('terminal content includes the current website biography, all projects and contact URLs', () => {
  assert.equal(typeof content.parsePortfolio, 'function');
  const data = content.parsePortfolio(html);
  assert.equal(data.home.name, 'Alim Bupeshev');
  assert.deepEqual(data.home.facts.find(fact => fact.label === 'Location'), { label: 'Location', value: 'Astana, Kazakhstan' });
  assert.ok(data.about.some(text => text.includes('I started coding at 12')));
  assert.equal(data.projects.length, 11);
  assert.equal(data.projects[0].name, 'Neuralese');
  assert.equal(data.projects[0].role, 'Co-Founder & CTO');
  assert.equal(data.links.find(link => link.label === 'github').url, 'https://github.com/Lyamon4');
  assert.equal(data.links.find(link => link.label === 'resume').url, 'https://www.alimbv.com/alim-bupeshev-resume.pdf');
  assert.ok(data.skills.some(skill => skill.value.includes('CUDA')));
  assert.ok(data.home.paragraphs[0].includes('Neuralese, a visual environment'));
});

test('source HTML cannot inject terminal controls or javascript links', () => {
  assert.equal(typeof content.parsePortfolio, 'function');
  const malicious = html.replace('I build AI', 'I \x1b[2Jbuild AI').replaceAll('https://t.me/Lyamon4ik', 'javascript:alert(1)');
  const data = content.parsePortfolio(malicious);
  assert.doesNotMatch(JSON.stringify(data), /\\u001b/);
  assert.ok(!data.links.some(link => link.url.startsWith('javascript:')));
  assert.ok(!data.links.some(link => link.label === 'telegram'));
});

test('the shared native lemon preserves the exact approved browser frame', async () => {
  const { createLemonRenderer } = await import('../../tui/ascii-lemon.js');
  assert.equal(typeof createLemonRenderer, 'function');
  const frame = createLemonRenderer()(0.25);
  assert.equal(createHash('sha256').update(frame).digest('hex'), 'e9e4e3dfacf7cb6496a2fc629f71d4db5c1656b6d9fb56cc46d928029d2abfda');
  const small = createLemonRenderer({ width: 30, height: 20 })(0.25);
  assert.ok(small.split('\n').length <= 20);
  assert.match(small, /lemon-leaf/);
});
