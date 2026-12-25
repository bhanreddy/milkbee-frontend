import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';

// Workers Builds installs the root package. Expo has its own lockfile.
if (!existsSync('mobile/node_modules/.bin/expo')) {
  execFileSync('npm', ['ci', '--include=dev', '--prefix', 'mobile'], { stdio: 'inherit' });
}
execFileSync('npm', ['run', 'build:web', '--prefix', 'mobile'], { stdio: 'inherit' });
// Expo copies mobile/public into the export, including stable catalog URLs.
if (!existsSync('mobile/dist/index.html') || !existsSync('mobile/dist/_expo/static/js/web') ||
    !existsSync('mobile/dist/assets/milk-classic-cow.jpg')) {
  throw new Error('Expo web export is incomplete. Check for another export writing to mobile/dist and rebuild.');
}
