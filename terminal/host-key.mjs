import { mkdir, readFile, writeFile, link, unlink, chmod } from 'node:fs/promises';
import { dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
import ssh2 from 'ssh2';

export function decodeHostKey(encoded) {
  const value = String(encoded).trim();
  if (value.length > 16384 || value.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) {
    throw new Error('Invalid base64 SSH host key.');
  }
  return validate(Buffer.from(value, 'base64'));
}

export async function loadHostKey(path) {
  try { return validate(await readFile(path)); } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  const temporary = `${path}.${randomUUID()}.tmp`;
  const generated = ssh2.utils.generateKeyPairSync('ed25519').private;
  await writeFile(temporary, generated, { flag: 'wx', mode: 0o600 });
  try {
    // Linking publishes a fully written key atomically, without replacing an existing identity.
    try { await link(temporary, path); } catch (error) { if (error.code !== 'EEXIST') throw error; }
  } finally { await unlink(temporary); }
  await chmod(path, 0o600);
  return validate(await readFile(path));
}

function validate(key) {
  const parsed = ssh2.utils.parseKey(key);
  if (parsed instanceof Error || !parsed.isPrivateKey()) throw new Error('Invalid SSH host key. Refusing to change the server identity automatically.');
  return key;
}
