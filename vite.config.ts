import { execFileSync } from 'node:child_process';
import { cloudflare } from '@cloudflare/vite-plugin';
import { defineConfig } from 'vite';

// Workers Builds calls "npx cf build" directly, bypassing npm build scripts.
// Export before Vite discovers and copies the public directory.
export default defineConfig(() => {
  // The Cloudflare plugin loads this config for multiple environments.
  if (!process.env.MILKBEE_EXPORTED) {
    execFileSync('npm', ['run', 'build:web'], { stdio: 'inherit' });
    process.env.MILKBEE_EXPORTED = '1';
  }
  return {
    publicDir: 'mobile/dist',
    plugins: [cloudflare()],
  };
});
