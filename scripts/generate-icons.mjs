// Gera todos os ícones e splash screens do PWA a partir de uma única imagem.
// Uso: coloque sua logo em public/brand/logo.png (1024x1024, fundo opaco ou transparente)
//      e rode `npm run icons`. Se não houver logo.png, usa public/brand/logo.svg.
import sharp from 'sharp';
import { existsSync, mkdirSync, copyFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pub = resolve(root, 'public');
const outDir = resolve(pub, 'icons');
mkdirSync(outDir, { recursive: true });

const png = resolve(pub, 'brand/logo.png');
const svg = resolve(pub, 'brand/logo.svg');
const src = existsSync(png) ? png : svg;
if (!existsSync(src)) {
  console.error('Nenhuma logo encontrada em public/brand/logo.png ou logo.svg');
  process.exit(1);
}

// Lê a cor de fundo do brand.ts sem precisar compilar TypeScript.
const { readFileSync } = await import('node:fs');
const brandTs = readFileSync(resolve(root, 'src/config/brand.ts'), 'utf8');
const bg = (brandTs.match(/darkBackground:\s*'([^']+)'/) || [])[1] || '#0b1120';

const base = () => sharp(src, { density: 600 });

async function square(size, file) {
  await base().resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toFile(resolve(outDir, file));
}

// Ícone "maskable": logo ocupa ~70% para sobrar a área de segurança do Android.
async function maskable(size, file) {
  const inner = Math.round(size * 0.7);
  const logo = await base().resize(inner, inner, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background: bg } })
    .composite([{ input: logo, gravity: 'center' }])
    .png()
    .toFile(resolve(outDir, file));
}

// iOS não aceita transparência no apple-touch-icon: compõe sobre o fundo.
async function apple(size, file) {
  const inner = Math.round(size * 0.82);
  const logo = await base().resize(inner, inner, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background: bg } })
    .composite([{ input: logo, gravity: 'center' }])
    .flatten({ background: bg })
    .png()
    .toFile(resolve(outDir, file));
}

async function splash(w, h) {
  const inner = Math.round(Math.min(w, h) * 0.32);
  const logo = await base().resize(inner, inner, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  await sharp({ create: { width: w, height: h, channels: 4, background: bg } })
    .composite([{ input: logo, gravity: 'center' }])
    .png({ compressionLevel: 9 })
    .toFile(resolve(outDir, `splash-${w}x${h}.png`));
}

await square(192, 'icon-192.png');
await square(512, 'icon-512.png');
await maskable(512, 'icon-maskable-512.png');
await apple(180, 'apple-touch-icon.png');
for (const [w, h] of [
  [1179, 2556],
  [1290, 2796],
  [1170, 2532],
  [1284, 2778],
  [1125, 2436],
  [750, 1334],
]) {
  await splash(w, h);
}
// Favicon
if (src === svg) copyFileSync(svg, resolve(pub, 'favicon.svg'));
else await sharp(src).resize(64, 64).png().toFile(resolve(pub, 'favicon.png'));

console.log(`Ícones gerados em public/icons a partir de ${src.replace(root, '.')}`);
