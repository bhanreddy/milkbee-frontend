import { execFileSync } from 'node:child_process';
import { cloudflare } from '@cloudflare/vite-plugin';
import { defineConfig } from 'vite';

// Workers Builds calls "npx cf build" directly, bypassing npm build scripts.
// Export before Vite discovers and copies the public directory.
export default defineConfig(() => {
  execFileSync('npm', ['run', 'build:web'], { stdio: 'inherit' });
  return {
    publicDir: 'mobile/dist',
    plugins: [cloudflare()],
  };
});
