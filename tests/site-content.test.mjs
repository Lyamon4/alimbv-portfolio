import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

function readSite(path) {
  try {
    return readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
  } catch {
    return '';
  }
}

const pages = {
  home: readSite('legacy/home/index.html'),
  about: readSite('legacy/about/index.html'),
  projects: readSite('legacy/projects/index.html'),
  skills: readSite('legacy/skills/index.html'),
};

const primarySite = readSite('index.html');
const terminalSite = readSite('terminal/index.html');
const sections = ['about', 'projects', 'skills', 'essays', 'links'];
const allHtml = Object.values(pages).join('\n');
const css = readSite('src/styles.css');
const viteConfig = readSite('vite.config.js');
const robots = readSite('public/robots.txt');
const sitemap = readSite('public/sitemap.xml');

test('renders the supplied scene on every full-screen page', () => {
  for (const [name, html] of Object.entries(pages)) {
    assert.match(html, /background\.gif/, `${name} is missing the animated background`);
    assert.match(html, /background-static\.png/, `${name} is missing the reduced-motion fallback`);
    assert.match(html, /class="scene-gif"/, `${name} is missing the GIF hook`);
    assert.match(html, /class="scene-static"/, `${name} is missing the static hook`);
    assert.match(html, /class="page-frame screen"/, `${name} is not a fixed screen`);
  }
});

test('turns the home page into one compact navigation screen', () => {
  for (const text of [
    'Alim Bupeshev',
    '14 y/o Developer &amp; Entrepreneur',
    'I build AI and web products independently.',
    'Currently exploring how technology can make learning, focus, and communication more human.',
  ]) {
    assert.ok(pages.home.includes(text), `missing home content: ${text}`);
  }

  for (const [href, label] of [
    ['/legacy/about/', 'about'],
    ['/legacy/projects/', 'projects'],
    ['/legacy/skills/', 'skills'],
  ]) {
    assert.match(pages.home, new RegExp(`href="${href}"[^>]*>${label}<`));
  }

  assert.match(pages.home, /class="topic-links"/);
  assert.match(pages.home, /class="home-time"[\s\S]*id="astana-time"/);
  assert.doesNotMatch(pages.home, /class="hero-meta"/);
});

test('adds the approved fundraising copy and tighter home rhythm', () => {
  assert.ok(pages.home.includes('Already raised $12k on'));
  assert.ok(pages.home.includes('In every room I walk into, I’m always the youngest.'));
  assert.match(
    pages.home,
    /href="https:\/\/neuralese\.asia" target="_blank" rel="noreferrer noopener">this thing<\/a>/,
  );
  assert.match(css, /\.home-time\s*{[\s\S]*?font-size:\s*16px;/);
  assert.match(css, /\.topic-links\s*{[\s\S]*?margin-top:\s*16px;/);
});

test('uses lowercase social labels and preserves every profile link on home', () => {
  for (const [label, href] of [
    ['telegram', 'https://t.me/Lyamon4ik'],
    ['github', 'https://github.com/Lyamon4'],
    ['linkedin', 'https://linkedin.com/in/alim-bupeshev-7b19b03b5'],
    ['instagram', 'https://instagram.com/Lyam.dev'],
    ['email', 'mailto:wifiskeleton300@gmail.com'],
  ]) {
    assert.ok(pages.home.includes(`href="${href}"`), `missing link: ${href}`);
    assert.ok(pages.home.includes(`>${label}</a>`), `missing lowercase label: ${label}`);
  }

  assert.match(pages.home, /target="_blank" rel="noreferrer noopener"/);
});

test('links the supplied resume beside the social profiles', () => {
  assert.ok(
    existsSync(new URL('../public/alim-bupeshev-resume.pdf', import.meta.url)),
    'missing public resume PDF',
  );
  assert.match(
    pages.home,
    /href="\/alim-bupeshev-resume\.pdf" target="_blank" rel="noreferrer noopener">resume<\/a>/,
  );
});

test('moves the biography to its own no-scroll page', () => {
  for (const text of [
    'About',
    '14 years old',
    'Republican Physics and Mathematics School',
    'I started coding at 12',
    'competitive math',
    'product',
    'Goalden',
    'basketball, planes, AI startups, LARP, and electronic music',
  ]) {
    assert.ok(pages.about.includes(text), `missing About content: ${text}`);
  }

  assert.match(pages.about, /href="\/legacy\/home\/"[^>]*>← home<\/a>/);
});

test('renders projects list on projects page', () => {
  for (const text of [
    'Projects',
    'Neuralese',
    'TurboMLX',
    'MemoryLLM',
    'CoreTensor',
    'Arduino Birthday Countdown',
    'ESP32 AdBlock',
    'Ospec333',
    'Orbit Downloader',
    'Prism',
    'Fizmat Street Journal',
    'Society.association',
  ]) {
    assert.ok(pages.projects.includes(text), `missing project content: ${text}`);
  }

  assert.ok((pages.projects.match(/>CEO</g) ?? []).length >= 2, 'missing CEO roles');
  assert.match(pages.projects, /href="\/legacy\/home\/"[^>]*>← home<\/a>/);
});

test('moves all skill groups to their own page', () => {
  for (const text of [
    'Skills',
    'Languages',
    'ML &amp; Systems',
    'Databases &amp; Storage',
    'Tools &amp; Infrastructure',
    'Python',
    'Rust',
    'CUDA',
    'Docker',
  ]) {
    assert.ok(pages.skills.includes(text), `missing skill content: ${text}`);
  }

  assert.match(pages.skills, /href="\/legacy\/home\/"[^>]*>← home<\/a>/);
});

test('removes achievements, the Prism award paragraph and contact section everywhere', () => {
  for (const removed of [
    'Achievements',
    'Get in touch',
    'Let\'s talk.',
    'My first product',
    '1st place at Zerde 2026',
    'bronze at INFOMATRIX ASIA 2026',
    'nFactorial Incubator 2026',
    'Youngest prize winner',
    '13 y/o',
    '13 years old',
  ]) {
    assert.ok(!allHtml.includes(removed), `removed content still exists: ${removed}`);
  }
});

test('preserves scrollable legacy pages and builds them alongside the new homepage', () => {
  assert.match(css, /html,[\s\S]*body[\s\S]*overflow-y:\s*auto/);
  assert.match(css, /\.screen[\s\S]*min-height:\s*100(?:s|d)?vh/);
  assert.match(css, /\.topic-links a[\s\S]*text-decoration/);

  for (const entry of ['index.html', 'terminal/index.html', ...sections.map(name => `${name}/index.html`), 'legacy/home/index.html', 'legacy/about/index.html', 'legacy/projects/index.html', 'legacy/skills/index.html']) {
    assert.ok(viteConfig.includes(entry), `missing Vite entry: ${entry}`);
  }
});

test('preserves the current project lineup and systems skills in the terminal', () => {
  for (const text of ['Neuralese', 'TurboMLX', 'MemoryLLM', 'CoreTensor', 'Arduino Birthday Countdown', 'ESP32 AdBlock', 'Ospec333', 'Orbit Downloader', 'Prism', 'Fizmat Street Journal', 'Society.association']) {
    assert.ok(terminalSite.includes(text), `missing terminal project: ${text}`);
  }
  for (const text of ['Go,', 'LSM-trees', 'key-value engines', 'WAL', 'vector search', 'CMake', 'Cargo']) {
    assert.ok(terminalSite.includes(text), `missing terminal skill: ${text}`);
  }
  assert.doesNotMatch(primarySite + terminalSite, /StriveAI|github\.com\/Lyamon4\/(?:TurboMLX|MemoryLLM|CoreTensor|ospec333)/i);
});

test('keeps the legacy archive available without indexing duplicate pages', () => {
  for (const [name, html] of Object.entries(pages)) {
    assert.ok(
      html.includes(`<link rel="canonical" href="https://www.alimbv.com/legacy/${name}/" />`),
      `missing canonical on ${name}`,
    );
    assert.ok(
      html.includes('<meta name="robots" content="noindex, follow" />'),
      `missing archive directive on ${name}`,
    );
  }
});

test('identifies Alim and the website with crawlable structured data', () => {
  const match = primarySite.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(match, 'missing JSON-LD graph');

  const data = JSON.parse(match[1]);
  const website = data['@graph'].find((entry) => entry['@type'] === 'WebSite');
  const person = data['@graph'].find((entry) => entry['@type'] === 'Person');

  assert.equal(website.name, 'Alim Bupeshev');
  assert.equal(website.url, 'https://www.alimbv.com/');
  assert.equal(person.name, 'Alim Bupeshev');
  assert.equal(person.url, 'https://www.alimbv.com/');
  assert.equal(person.image, 'https://www.alimbv.com/avatar.jpg');
  assert.ok(person.sameAs.includes('https://github.com/Lyamon4'));
  assert.ok(person.sameAs.includes('https://linkedin.com/in/alim-bupeshev-7b19b03b5'));

  assert.ok(primarySite.includes('<meta property="og:url" content="https://www.alimbv.com/" />'));
  assert.ok(primarySite.includes('<meta property="og:image" content="https://www.alimbv.com/avatar.jpg" />'));
});

test('publishes robots.txt and indexes the site and terminal but not the archive', () => {
  assert.equal(
    robots,
    'User-agent: *\nAllow: /\nSitemap: https://www.alimbv.com/sitemap.xml\n',
  );

  for (const path of ['', 'terminal/', ...sections.map(name => `${name}/`)]) {
    assert.ok(sitemap.includes(`<loc>https://www.alimbv.com/${path}</loc>`), `missing from sitemap: /${path}`);
  }
  assert.doesNotMatch(sitemap, /legacy|tui/);
});

test('serves the simple site at the root and the terminal at /terminal/', () => {
  assert.match(primarySite, /hey, i am alim\./);
  assert.match(primarySite, /rel="canonical" href="https:\/\/www\.alimbv\.com\/"/);
  for (const name of [...sections, 'terminal']) assert.ok(primarySite.includes(`href="/${name}/"`), `home does not link to ${name}`);
  for (const href of ['https://x.com/larpalim', 'https://github.com/Lyamon4', 'https://instagram.com/Lyam.dev', 'https://www.tiktok.com/@lyam.dev', 'mailto:wifiskeleton300@gmail.com']) {
    assert.ok(primarySite.includes(`href="${href}"`), `missing home link: ${href}`);
  }
  assert.match(terminalSite, /class="terminal-window"/);
  assert.match(terminalSite, /class="ascii-lemon"/);
  assert.match(terminalSite, /rel="canonical" href="https:\/\/www\.alimbv\.com\/terminal\/"/);
  assert.doesNotMatch(primarySite + terminalSite, /noindex|\(demo\)|class="scene-gif"/);
});

test('every section page renders the matching terminal template', async () => {
  const { default: config } = await import('../vite.config.js');
  const include = config.plugins[0].transformIndexHtml.handler;
  for (const [name, text] of [['about', 'I started coding at 12'], ['projects', 'TurboMLX'], ['skills', 'LSM-trees'], ['essays', 'essay-list'], ['links', 'linkedin']]) {
    const html = include(readSite(`${name}/index.html`));
    assert.ok(html.includes(text), `${name} page is missing its section`);
    assert.doesNotMatch(html, /<!-- terminal:|<template/);
  }
  assert.throws(() => include('<!-- terminal:missing -->'), /page-missing/);
});

test('redirects previous entry URLs without catching terminal assets or legacy sections', () => {
  const { redirects } = JSON.parse(readSite('vercel.json'));
  for (const [source, destination] of [
    ['/legacy', '/legacy/home/'],
    ['/tui', '/terminal/'],
  ]) {
    for (const suffix of ['', '/']) {
      assert.ok(redirects.some(rule => rule.source === source + suffix && rule.destination === destination && rule.permanent));
    }
  }
  assert.ok(!redirects.some(rule => rule.source === '/tui/app.js' || rule.source === '/legacy/about/' || sections.some(name => rule.source.startsWith(`/${name}`))));
});
