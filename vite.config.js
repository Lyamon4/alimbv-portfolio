import { resolve } from 'node:path';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { defineConfig } from 'vite';

const root = import.meta.dirname;
const { redirects } = JSON.parse(readFileSync(resolve(root, 'vercel.json'), 'utf8'));
const redirectTargets = new Map(redirects.map(({ source, destination }) => [source, destination]));

// Same routing as production: vercel.json redirects, and /terminal opens /terminal/.
function routePages(request, response, next) {
  const url = new URL(request.url, 'http://localhost');
  const target = redirectTargets.get(url.pathname)
    ?? (/^(\/[\w-]+)+$/.test(url.pathname) && existsSync(resolve(root, `.${url.pathname}/index.html`)) ? `${url.pathname}/` : null);
  if (!target) return next();
  response.writeHead(307, { Location: target + url.search });
  response.end();
}

// The terminal templates are the single source of section text. A page opts in with <!-- terminal:NAME -->.
function includeTerminalSections(html) {
  return html.replace(/<!-- terminal:(\w+) -->/g, (_, name) => {
    const source = readFileSync(resolve(root, 'terminal/index.html'), 'utf8');
    const section = source.match(new RegExp(`<template id="page-${name}">([\\s\\S]*?)</template>`));
    if (!section) throw new Error(`terminal/index.html has no page-${name} template`);
    return section[1].trim().replace(/ [↗↓](?=<)/g, '');
  });
}

const essays = readdirSync(resolve(root, 'essays'), { withFileTypes: true })
  .filter(entry => entry.isDirectory())
  .map(entry => `essays/${entry.name}/index.html`);

export default defineConfig({
  appType: 'mpa',
  plugins: [{
    name: 'portfolio-pages',
    configureServer(server) { server.middlewares.use(routePages); },
    configurePreviewServer(server) { server.middlewares.use(routePages); },
    transformIndexHtml: { order: 'pre', handler: includeTerminalSections },
  }],
  build: {
    rollupOptions: {
      input: [
        'index.html',
        'about/index.html',
        'projects/index.html',
        'skills/index.html',
        'essays/index.html',
        'links/index.html',
        'terminal/index.html',
        'legacy/home/index.html',
        'legacy/about/index.html',
        'legacy/projects/index.html',
        'legacy/skills/index.html',
        ...essays,
      ].map(page => resolve(root, page)),
    },
  },
});
