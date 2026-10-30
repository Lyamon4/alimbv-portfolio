import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createConnection } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import ssh2 from 'ssh2';
import test from 'node:test';
import { loadPortfolio } from '../content.mjs';

let transport = {};
let keys = {};
try { transport = await import('../server.mjs'); } catch (error) { if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error; }
try { keys = await import('../host-key.mjs'); } catch (error) { if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error; }
const hostKey = ssh2.utils.generateKeyPairSync('ed25519').private;
const publicKey = ssh2.utils.parseKey(hostKey).getPublicSSH();

async function setup(t, limits = {}) {
  assert.equal(typeof transport.createPortfolioServer, 'function');
  const server = transport.createPortfolioServer({ hostKey, portfolio: loadPortfolio(), limits });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  let serverSocket;
  server.on('connection', socket => { serverSocket = socket; });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const client = new ssh2.Client();
  client.on('error', () => {});
  t.after(() => client.destroy());
  client.connect({ host: '127.0.0.1', port: server.address().port, username: 'visitor', readyTimeout: 2000, hostVerifier: key => key.equals(publicKey) });
  await once(client, 'ready');
  return { client, server, get serverSocket() { return serverSocket; } };
}

function shell(client, options = { term: 'xterm-256color', cols: 100, rows: 32 }) {
  return new Promise((resolve, reject) => client.shell(options, (error, stream) => error ? reject(error) : resolve(stream)));
}

async function until(stream, predicate) {
  let text = '';
  for await (const chunk of stream.iterator({ destroyOnReturn: false })) {
    text += chunk;
    if (predicate(text)) return text;
  }
  throw new Error('SSH stream ended before the expected screen');
}

test('a real SSH client navigates the application without credentials and exits cleanly', { timeout: 6000 }, async t => {
  const { client } = await setup(t);
  const stream = await shell(client);
  assert.match(await until(stream, text => text.includes('AlimBupeshev')), /fastfetch/);
  stream.write('3');
  assert.match(await until(stream, text => text.includes('TurboMLX')), /Neuralese/);
  stream.setWindow(18, 48, 0, 0);
  stream.write('5');
  assert.match(await until(stream, text => text.includes('github.com')), /Links/);
  const closed = once(stream, 'close');
  stream.resume();
  stream.write('q');
  await closed;
});

test('SSH exec, SFTP and TCP forwarding are refused instead of reaching the OS', { timeout: 6000 }, async t => {
  const { client } = await setup(t);
  await assert.rejects(new Promise((resolve, reject) => client.exec('id', (error, stream) => error ? reject(error) : resolve(stream))));
  await assert.rejects(new Promise((resolve, reject) => client.sftp((error, sftp) => error ? reject(error) : resolve(sftp))));
  await assert.rejects(new Promise((resolve, reject) => client.forwardOut('127.0.0.1', 1234, '127.0.0.1', 22, (error, stream) => error ? reject(error) : resolve(stream))));
  await assert.rejects(new Promise((resolve, reject) => client.forwardIn('127.0.0.1', 0, (error, port) => error ? reject(error) : resolve(port))));
});

test('non-PTY SSH outputs readable content and closes, without terminal escapes', { timeout: 6000 }, async t => {
  const { client } = await setup(t);
  const stream = await shell(client, false);
  let text = '';
  for await (const chunk of stream) text += chunk;
  assert.match(text, /Alim Bupeshev/);
  assert.match(text, /TurboMLX/);
  assert.match(text, /https:\/\/github.com\/Lyamon4/);
  assert.doesNotMatch(text, /\x1b/);
});

test('idle sessions close and free their connection slot', { timeout: 6000 }, async t => {
  const { client, server } = await setup(t, { idleMs: 120, perIP: 1 });
  const disconnected = once(client, 'close');
  const stream = await shell(client);
  stream.resume();
  await once(stream, 'close');
  await disconnected;
  const next = new ssh2.Client();
  next.on('error', () => {});
  t.after(() => next.destroy());
  next.connect({ host: '127.0.0.1', port: server.address().port, username: 'next', readyTimeout: 2000, hostVerifier: key => key.equals(publicKey) });
  await once(next, 'ready');
});

test('the SSH host identity is persistent and private on disk', async t => {
  assert.equal(typeof keys.loadHostKey, 'function');
  const folder = await mkdtemp(join(tmpdir(), 'alimbv-host-key-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const path = join(folder, 'keys', 'host_ed25519');
  const first = await keys.loadHostKey(path);
  const second = await keys.loadHostKey(path);
  assert.deepEqual(first, second);
  assert.deepEqual(first, await readFile(path));
  assert.ok(ssh2.utils.parseKey(first).getPublicSSH().length > 0);
  if (process.platform !== 'win32') assert.equal((await stat(path)).mode & 0o777, 0o600);
});

test('a sealed host-key variable can preserve identity without a writable volume', () => {
  assert.equal(typeof keys.decodeHostKey, 'function');
  const encoded = Buffer.from(hostKey).toString('base64');
  assert.equal(keys.decodeHostKey(encoded).toString(), hostKey);
  assert.throws(() => keys.decodeHostKey('not a key'), /host key/i);
  assert.throws(() => keys.decodeHostKey(Buffer.from('invalid').toString('base64')), /host key/i);
});

test('excess connections are refused before they can open another application', { timeout: 6000 }, async t => {
  const { server } = await setup(t, { perIP: 1 });
  const extra = new ssh2.Client();
  extra.on('error', () => {});
  t.after(() => extra.destroy());
  extra.connect({ host: '127.0.0.1', port: server.address().port, username: 'extra', readyTimeout: 1000, hostVerifier: key => key.equals(publicKey) });
  await assert.rejects(once(extra, 'ready'));
});

test('connections that never finish the SSH handshake are timed out', { timeout: 6000 }, async t => {
  const server = transport.createPortfolioServer({ hostKey, portfolio: loadPortfolio(), limits: { handshakeMs: 50 } });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const socket = createConnection({ host: '127.0.0.1', port: server.address().port });
  socket.on('error', () => {});
  socket.resume();
  t.after(() => socket.destroy());
  await once(socket, 'close');
  assert.equal(socket.destroyed, true);
});

test('dripping handshake bytes cannot extend the absolute handshake deadline', { timeout: 6000 }, async t => {
  const server = transport.createPortfolioServer({ hostKey, portfolio: loadPortfolio(), limits: { handshakeMs: 60 } });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const socket = createConnection({ host: '127.0.0.1', port: server.address().port });
  socket.on('error', () => {}); socket.resume();
  t.after(() => socket.destroy());
  await once(socket, 'connect');
  const drip = setInterval(() => { if (!socket.destroyed) socket.write('S'); }, 10);
  t.after(() => clearInterval(drip));
  await delay(220);
  assert.equal(socket.destroyed, true, 'an unfinished handshake must close even with continuous bytes');
});

test('authenticated clients that never request a shell cannot bypass the idle limit', { timeout: 6000 }, async t => {
  const { client } = await setup(t, { idleMs: 60 });
  let closed = false;
  client.once('close', () => { closed = true; });
  await delay(200);
  assert.equal(closed, true, 'idle limits apply before a shell or channel exists');
});

test('a slow SSH reader with a huge channel window cannot grow the TCP output queue', { timeout: 6000 }, async t => {
  const connection = await setup(t);
  const stream = await shell(connection.client);
  await until(stream, text => text.includes('AlimBupeshev'));
  // Only this adversarial test uses ssh2 internals to advertise a hostile receive window.
  connection.client._protocol.channelWindowAdjust(stream.outgoing.id, 0x70000000);
  connection.client._sock.pause();
  stream.write('12'.repeat(2048));
  await delay(160);
  assert.ok(connection.serverSocket.writableLength < 131072, `queued ${connection.serverSocket.writableLength} TCP bytes`);
  connection.client._sock.resume();
  stream.resume();
});
