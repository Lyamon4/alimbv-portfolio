import { createServer } from 'node:net';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import ssh2 from 'ssh2';
import { createTerminalSession, plainPortfolio } from './app.mjs';
import { loadPortfolio } from './content.mjs';
import { loadHostKey, decodeHostKey } from './host-key.mjs';
import { createSSHOutput } from './ssh-output.mjs';

const id = (ip, port) => `${ip.replace(/^::ffff:/, '')}:${port}`;
const rejectRequest = (_accept, reject) => reject?.();

export function createPortfolioServer({ hostKey, portfolio, limits = {} }) {
  const policy = { maxConnections: 32, perIP: 4, handshakeMs: 10000, idleMs: 300000, lifetimeMs: 1800000, ...limits };
  const sockets = new Map();
  const handshakes = new WeakMap();
  const perIP = new Map();
  const ssh = new ssh2.Server({ hostKeys: [hostKey], ident: 'alimbv-portfolio' });
  const server = createServer(socket => {
    const ip = socket.remoteAddress;
    if (sockets.size >= policy.maxConnections || (perIP.get(ip) || 0) >= policy.perIP) { socket.destroy(); return; }
    const key = id(ip, socket.remotePort);
    sockets.set(key, socket);
    perIP.set(ip, (perIP.get(ip) || 0) + 1);
    const handshake = setTimeout(() => socket.destroy(), policy.handshakeMs).unref();
    handshakes.set(socket, handshake);
    socket.on('error', () => socket.destroy());
    const lifetime = setTimeout(() => socket.destroy(), policy.lifetimeMs).unref();
    socket.once('close', () => {
      clearTimeout(lifetime);
      clearTimeout(handshake);
      sockets.delete(key);
      const remaining = (perIP.get(ip) || 1) - 1;
      if (remaining) perIP.set(ip, remaining);
      else perIP.delete(ip);
    });
    ssh.injectSocket(socket);
  });

  ssh.on('connection', (client, info) => {
    const socket = sockets.get(id(info.ip, info.port));
    if (!socket) { client.end(); return; }
    let sessionActive = false;
    let idle;
    let finishConnection = () => socket.destroy();
    function activity() {
      clearTimeout(idle);
      idle = setTimeout(() => finishConnection(), policy.idleMs).unref();
    }
    socket.once('close', () => clearTimeout(idle));
    client.on('error', () => socket.destroy());
    client.on('authentication', context => {
      // This is a public read-only application, not a login to the host operating system.
      if (context.method === 'none') context.accept();
      else context.reject(['none']);
    });
    client.on('ready', () => { clearTimeout(handshakes.get(socket)); activity(); });
    client.on('request', rejectRequest);
    client.on('tcpip', rejectRequest);
    client.on('openssh.streamlocal', rejectRequest);
    client.on('session', (accept, reject) => {
      if (sessionActive) { reject(); return; }
      sessionActive = true;
      const session = accept();
      let pty;
      let application;
      let started = false;
      const cleanup = () => { application?.dispose(); };
      session.once('close', () => { cleanup(); socket.removeListener('close', cleanup); sessionActive = false; });
      socket.once('close', cleanup);
      for (const request of ['exec', 'sftp', 'subsystem', 'auth-agent', 'x11', 'env']) session.on(request, rejectRequest);
      session.on('pty', (acceptPty, rejectPty, settings) => {
        if (started || pty) { rejectPty?.(); return; }
        pty = { cols: settings.cols, rows: settings.rows, term: settings.term };
        acceptPty?.();
      });
      session.on('window-change', (acceptResize, _rejectResize, settings) => {
        application?.resize(settings.cols, settings.rows);
        acceptResize?.();
      });
      session.on('shell', (acceptShell, rejectShell) => {
        if (started) { rejectShell?.(); return; }
        started = true;
        const channel = acceptShell();
        channel.on('error', () => socket.destroy());
        channel.once('close', () => { cleanup(); client.end(); });
        if (!pty || pty.term === 'dumb') {
          channel.exit(0);
          channel.end(plainPortfolio(portfolio));
          return;
        }
        const finish = () => {
          clearTimeout(idle);
          cleanup();
          if (!channel.destroyed) { channel.exit(0); channel.end(); }
          client.end();
        };
        finishConnection = finish;
        const output = createSSHOutput(channel, socket);
        application = createTerminalSession({
          input: channel, output, portfolio, cols: pty.cols, rows: pty.rows,
          color: /256color|direct|truecolor/.test(pty.term) ? true : 'basic',
          onActivity: activity, onExit: finish,
        });
        activity();
      });
    });
  });

  const close = server.close.bind(server);
  server.close = callback => {
    for (const socket of sockets.values()) socket.destroy();
    return close(callback);
  };
  return server;
}

async function main() {
  const host = process.env.HOST || '127.0.0.1';
  const port = Number(process.env.PORT || 2222);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be between 1 and 65535.');
  const keyPath = process.env.HOST_KEY_PATH || fileURLToPath(new URL('../.terminal-data/ssh_host_ed25519', import.meta.url));
  const hostKey = process.env.HOST_KEY_BASE64 !== undefined
    ? decodeHostKey(process.env.HOST_KEY_BASE64)
    : await loadHostKey(keyPath);
  const server = createPortfolioServer({ hostKey, portfolio: loadPortfolio() });
  server.on('error', error => { console.error(`SSH server: ${error.message}`); process.exitCode = 1; });
  const fingerprint = createHash('sha256').update(ssh2.utils.parseKey(hostKey).getPublicSSH()).digest('base64').replace(/=+$/, '');
  server.listen(port, host, () => console.log(`Portfolio SSH listening on ${host}:${port}\nHost key: SHA256:${fingerprint}\nConnect: ssh -p ${port} visitor@${host}`));
  process.once('SIGINT', () => server.close());
  process.once('SIGTERM', () => server.close());
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
