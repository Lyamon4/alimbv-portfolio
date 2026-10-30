import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

const { redirects } = JSON.parse(readFileSync(new URL('./vercel.json', import.meta.url), 'utf8'));
const redirectTargets = new Map(redirects.map(({ source, destination }) => [source.replace(/\/+$/, ''), destination]));

function redirectMovedPages(request, response, next) {
  const url = new URL(request.url, 'http://localhost');
  const path = url.pathname.replace(/\/index\.html$/, '').replace(/\/+$/, '');
  const target = redirectTargets.get(path);
  if (!target) return next();
  const destination = new URL(target, 'http://localhost');
  destination.search = url.search;
  response.writeHead(307, { Location: destination.pathname + destination.search + destination.hash });
  response.end();
}

export default defineConfig({
  plugins: [{
    name: 'portfolio-route-redirects',
    configureServer(server) { server.middlewares.use(redirectMovedPages); },
    configurePreviewServer(server) { server.middlewares.use(redirectMovedPages); },
  }],
  build: {
    rollupOptions: {
      input: {
        home: resolve(import.meta.dirname, 'index.html'),
        legacyHome: resolve(import.meta.dirname, 'legacy/home/index.html'),
        legacyAbout: resolve(import.meta.dirname, 'legacy/about/index.html'),
        legacyProjects: resolve(import.meta.dirname, 'legacy/projects/index.html'),
        legacySkills: resolve(import.meta.dirname, 'legacy/skills/index.html'),
      },
    },
  },
});
