#!/usr/bin/env node
import { createTerminalSession, plainPortfolio } from './app.mjs';
import { loadPortfolio } from './content.mjs';

const data = loadPortfolio();
if (!process.stdin.isTTY || !process.stdout.isTTY || process.env.TERM === 'dumb') {
  process.stdout.write(plainPortfolio(data));
} else {
  let session;
  function finish() {
    session?.dispose();
    if (process.stdin.isRaw) process.stdin.setRawMode(false);
    process.stdin.pause();
    process.stdout.removeListener('resize', resize);
    process.removeListener('SIGINT', finish);
    process.removeListener('SIGTERM', finish);
  }
  function resize() { session.resize(process.stdout.columns, process.stdout.rows); }
  process.stdin.setRawMode(true);
  session = createTerminalSession({ input: process.stdin, output: process.stdout, portfolio: data, cols: process.stdout.columns, rows: process.stdout.rows, color: !('NO_COLOR' in process.env), onExit: finish });
  process.stdout.on('resize', resize);
  process.once('SIGINT', finish);
  process.once('SIGTERM', finish);
  process.stdin.once('end', finish);
  process.stdin.resume();
}
