FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --omit=optional --ignore-scripts && npm cache clean --force
COPY index.html ./
COPY tui/ascii-lemon.js ./tui/ascii-lemon.js
COPY terminal/*.mjs ./terminal/
RUN mkdir -p /app/.terminal-data && chown -R node:node /app
USER node
ENV HOST=0.0.0.0 PORT=2222 HOST_KEY_PATH=/app/.terminal-data/ssh_host_ed25519
EXPOSE 2222
CMD ["node", "terminal/server.mjs"]
