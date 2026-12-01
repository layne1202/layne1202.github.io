import { execSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectDir = path.resolve(__dirname, '..');
const outDir = path.join(projectDir, 'out');
const targetDir = path.resolve(projectDir, '..', 'resume');

// Clean previous export directory to avoid stale assets
if (existsSync(outDir)) {
  rmSync(outDir, { recursive: true, force: true });
}

console.log('[export-pages] Building static Next.js export for basePath "/resume"...');
const npxBin = process.platform === 'win32' ? 'npx.cmd' : 'npx';
execSync(`${npxBin} next build`, {
  cwd: projectDir,
  stdio: 'inherit',
  env: {
    ...process.env,
    STATIC_EXPORT: '1',
  },
});

if (!existsSync(outDir)) {
  throw new Error(`Expected static export output at ${outDir}, but directory was not found.`);
}

// Replace ../resume cleanly with freshly built static files
if (existsSync(targetDir)) {
  rmSync(targetDir, { recursive: true, force: true });
}
mkdirSync(targetDir, { recursive: true });
cpSync(outDir, targetDir, { recursive: true });

console.log(`[export-pages] Static site synced cleanly to ${targetDir}`);
