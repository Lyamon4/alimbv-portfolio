import { readFileSync } from 'node:fs';
import { parse } from 'parse5';

const BASE = 'https://www.alimbv.com/';
const attr = (node, name) => node?.attrs?.find(item => item.name === name)?.value || '';
const children = node => node?.content?.childNodes || node?.childNodes || [];
const hasClass = (node, name) => attr(node, 'class').split(/\s+/).includes(name);
const clean = text => String(text).replace(/\s+/g, ' ').replace(/[\x00-\x1f\x7f-\x9f]/g, '').trim();
const rawText = node => node?.nodeName === '#text' ? node.value : children(node).map(rawText).join('');
const text = node => clean(rawText(node));

function findAll(node, predicate) {
  return [...(predicate(node) ? [node] : []), ...children(node).flatMap(child => findAll(child, predicate))];
}
const first = (node, predicate) => findAll(node, predicate)[0];
const tag = (node, name) => first(node, child => child.tagName === name);
const paragraphs = node => findAll(node, child => child.tagName === 'p').map(text);

function safeURL(href) {
  if (!href) return '';
  try {
    const url = new URL(clean(href), BASE);
    return ['https:', 'http:', 'mailto:'].includes(url.protocol) ? url.href : '';
  } catch { return ''; }
}

export function parsePortfolio(html) {
  const document = parse(html);
  const page = name => first(document, node => node.tagName === 'template' && attr(node, 'id') === `page-${name}`);
  const home = page('home');
  const facts = first(home, node => hasClass(node, 'profile-facts'));
  const name = tag(home, 'h1');
  if (!home || !name) throw new Error('The primary portfolio home template is missing.');
  const groups = (root, className) => children(first(root, node => hasClass(node, className)))
    .filter(node => node.tagName === 'div')
    .map(node => ({ label: text(tag(node, 'dt')), value: text(tag(node, 'dd')) }));
  return {
    home: {
      name: clean(attr(name, 'aria-label') || text(name).replace(/^lyam@\s*/, '')),
      facts: children(facts).filter(node => node.tagName === 'div').map(node => ({ label: text(tag(node, 'dt')), value: text(tag(node, 'dd')) })),
      paragraphs: paragraphs(first(home, node => hasClass(node, 'intro-copy'))),
    },
    about: paragraphs(first(page('about'), node => hasClass(node, 'prose'))),
    projects: findAll(page('projects'), node => hasClass(node, 'project')).map(node => ({
      name: text(tag(node, 'h2')).replace(/\s*↗$/, ''),
      role: text(tag(tag(node, 'header'), 'span')),
      paragraphs: paragraphs(node),
      url: safeURL(attr(tag(node, 'a'), 'href')),
    })),
    skills: groups(page('skills'), 'skills-list'),
    links: findAll(first(page('links'), node => hasClass(node, 'link-list')), node => node.tagName === 'a')
      .map(node => ({ label: text(tag(node, 'span')), value: text(children(node).filter(child => child.tagName === 'span')[1]).replace(/\s*[↗↓]$/, ''), url: safeURL(attr(node, 'href')) }))
      .filter(link => link.url),
  };
}

export function loadPortfolio() {
  return parsePortfolio(readFileSync(new URL('../index.html', import.meta.url), 'utf8'));
}
