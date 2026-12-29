// npm run demo: the app with the sample mill, with no database and no login. Everything stays in your browser.
import { spawnSync } from 'node:child_process';

const next = (...args) => {
  const { status } = spawnSync(process.execPath, ['node_modules/next/dist/bin/next', ...args], { stdio: 'inherit', env: { ...process.env, GILING_PREVIEW: '1' } });
  if (status) process.exit(status);
};
if (!process.argv.includes('--no-build')) next('build');
if (!process.argv.includes('--build-only')) {
  console.log('\nThe demo: http://localhost:4174  (stop it with Ctrl+C)\n');
  next('start', '-p', '4174');
}
