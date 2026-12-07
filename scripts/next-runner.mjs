import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const nextBin = require.resolve('next/dist/bin/next');

const mode = process.argv[2] === 'start' ? 'start' : 'dev';
const rawArgs = process.argv.slice(3);

let port = process.env.PORT && process.env.PORT !== '8080' ? process.env.PORT : '3000';
let host = '127.0.0.1';
const passthrough = [];

for (let i = 0; i < rawArgs.length; i += 1) {
  const arg = rawArgs[i];
  if (arg === '--port' || arg === '-p') {
    if (rawArgs[i + 1]) {
      port = rawArgs[i + 1];
      i += 1;
    }
  } else if (arg.startsWith('--port=')) {
    port = arg.slice('--port='.length) || port;
  } else if (arg === '--host' || arg === '-H' || arg === '--hostname') {
    if (rawArgs[i + 1]) {
      host = rawArgs[i + 1];
      i += 1;
    }
  } else if (arg.startsWith('--host=')) {
    host = arg.slice('--host='.length) || host;
  } else if (arg.startsWith('--hostname=')) {
    host = arg.slice('--hostname='.length) || host;
  } else if (arg === '--') {
    continue;
  } else {
    passthrough.push(arg);
  }
}

const child = spawn(
  process.execPath,
  [nextBin, mode, '-p', port, '-H', host, ...passthrough],
  { stdio: 'inherit', env: process.env }
);

const forward = (signal) => {
  if (!child.killed) {
    child.kill(signal);
  }
};
process.on('SIGINT', () => forward('SIGINT'));
process.on('SIGTERM', () => forward('SIGTERM'));

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
  } else {
    process.exit(code ?? 0);
  }
});
