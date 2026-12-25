import { execFileSync } from 'node:child_process';
import { cloudflare } from '@cloudflare/vite-plugin';
import { defineConfig } from 'vite';

// Workers Builds can call cf build directly. Export once before Vite copies
// publicDir, even when the plugin loads the config for several environments.
export default defineConfig(() => {
  if (!process.env.MILKBEE_EXPORTED) {
    execFileSync('npm', ['run', 'build:web'], {
      stdio: 'inherit',
      env: { ...process.env, NODE_ENV: 'production', EXPO_PUBLIC_API_URL: '' },
    });
    process.env.MILKBEE_EXPORTED = '1';
  }
  return { publicDir: 'mobile/dist', plugins: [cloudflare()] };
});
