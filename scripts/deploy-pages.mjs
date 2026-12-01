// Publica o build na branch gh-pages (alternativa ao GitHub Actions).
// Uso: npm run deploy   (lê VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY do .env.local, se existir)
import { execSync } from 'node:child_process';
import { copyFileSync, writeFileSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(root, 'dist');
const run = (cmd, cwd = root) => execSync(cmd, { cwd, stdio: 'inherit' });
const out = (cmd) => execSync(cmd, { cwd: root }).toString().trim();

const envFile = resolve(root, '.env.local');
if (existsSync(envFile)) {
  const env = readFileSync(envFile, 'utf8');
  if (/VITE_SUPABASE_URL=\S+/.test(env) && !/VITE_SUPABASE_ANON_KEY=\S+/.test(env)) {
    console.error('\n✖ Falta a VITE_SUPABASE_ANON_KEY no .env.local (Supabase > Project Settings > API Keys > anon > Copy).\n');
    process.exit(1);
  }
}

run('npm test');
run('npm run build');
copyFileSync(resolve(dist, 'index.html'), resolve(dist, '404.html'));
writeFileSync(resolve(dist, '.nojekyll'), '');

const remote = out('git remote get-url origin');
const sha = out('git rev-parse --short HEAD');
rmSync(resolve(dist, '.git'), { recursive: true, force: true });
run('git init -q -b gh-pages', dist);
run('git add -A', dist);
run(`git -c user.name="deploy" -c user.email="deploy@localhost" commit -q -m "Deploy ${sha}"`, dist);
run(`git push -q -f ${remote} gh-pages`, dist);
rmSync(resolve(dist, '.git'), { recursive: true, force: true });
console.log('Publicado em https://lorddeadvader.github.io/metas-dkasa/');
