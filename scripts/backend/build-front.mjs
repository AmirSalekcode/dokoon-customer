// Builds the five apps for compose.front.yml into dev-dist/<app>. The public map keys come from .env.frontend.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const env = {
  ...process.env,
  VITE_API_BASE_URL: '',
  VITE_ADMIN_API_BASE_URL: '',
  VITE_USE_MOCKS: '0',
  // The server offers orders only to couriers inside the restaurant's city: here the courier stands in Nain.
  VITE_COURIER_TEST_POINT: process.env.VITE_COURIER_TEST_POINT ?? '32.8675,53.0805',
};
if (existsSync('.env.frontend'))
  for (const [, key, value] of readFileSync('.env.frontend', 'utf8').matchAll(
    /^(VITE_(?:NESHAN|BALAD)_MAP_KEY|VITE_DEFAULT_MAP)=(.*)$/gm,
  ))
    env[key] = value.trim();

const build = (app) =>
  new Promise((resolve) => {
    const config = app === 'customer' ? 'vite.config.ts' : `vite.${app}.config.ts`;
    const args = ['node_modules/vite/bin/vite.js', 'build', '--config', config, '--mode', 'production'];
    spawn(process.execPath, [...args, '--outDir', `dev-dist/${app}`, '--emptyOutDir'], {
      env,
      stdio: ['ignore', 'ignore', 'inherit'],
    }).on('exit', (code) => {
      console.log(`${app}: ${code === 0 ? 'built' : `failed (${code})`}`);
      if (code) process.exitCode = 1;
      resolve();
    });
  });

await Promise.all(['customer', 'panel', 'courier'].map(build));
await Promise.all(['site', 'admin'].map(build));
