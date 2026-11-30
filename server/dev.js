import { spawn } from 'node:child_process';

const isWindows = process.platform === 'win32';

const api = spawn('node', ['server/index.js'], {
  stdio: 'inherit',
  env: { ...process.env, PORT: process.env.PORT || '4000' },
});

const vite = spawn(isWindows ? 'npx.cmd' : 'npx', ['vite'], {
  stdio: 'inherit',
  shell: isWindows,
});

function shutdown(signal) {
  api.kill(signal);
  vite.kill(signal);
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

api.on('exit', (code) => {
  if (code !== 0 && code !== null) {
    vite.kill();
    process.exit(code);
  }
});

vite.on('exit', (code) => {
  api.kill();
  process.exit(code ?? 0);
});
