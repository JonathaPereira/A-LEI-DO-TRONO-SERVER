'use strict';

const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const outDir = path.join(root, 'out');
const targetDir = path.join(root, 'artifacts/men-trono-communication');

function isGameAsset(relativePath) {
  const normalized = relativePath.split(path.sep).join('/');
  return (
    normalized.startsWith('roguelite/') ||
    normalized.startsWith('atalaia/') ||
    normalized.startsWith('nexus/') ||
    normalized.startsWith('assets/azul/') ||
    normalized.startsWith('assets/cards/') ||
    normalized.startsWith('assets/ticket-to-ride/') ||
    normalized.startsWith('assets/splendor/') ||
    normalized.startsWith('assets/love-letter/') ||
    normalized.startsWith('assets/similo/') ||
    normalized.startsWith('assets/manual/') ||
    normalized.startsWith('manual/') ||
    normalized === 'assets/portal_realms.png'
  );
}

function isExcludedFromCommunication(relativePath) {
  const normalized = relativePath.split(path.sep).join('/');
  return isGameAsset(normalized) || normalized.startsWith('hall-3d/');
}

function copyFiltered(src, dest, rel = '') {
  if (!fs.existsSync(src)) return;
  const stats = fs.statSync(src);
  if (stats.isDirectory()) {
    for (const child of fs.readdirSync(src)) {
      const childRel = rel ? `${rel}/${child}` : child;
      if (!isExcludedFromCommunication(childRel)) {
        copyFiltered(path.join(src, child), path.join(dest, child), childRel);
      }
    }
  } else {
    if (!isExcludedFromCommunication(rel)) {
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(src, dest);
    }
  }
}

// Only the standalone communication bundle needs smaller copies. The fixed
// sprite coordinates used for faces, walking and sitting require native sizes.
async function compactCourt() {
  const sharp = require('sharp');
  const dir = path.join(targetDir, 'assets', 'court');
  const widths = {
    day: 1280,
    night: 1280,
    table: 640,
    seat: 220,
    outfits: 768,
    hair: 768,
    hats: 768,
    weapons: 768,
    gear: 768,
  };
  for (const file of fs.readdirSync(dir)) {
    if (!file.endsWith('.webp')) continue;
    const dest = path.join(dir, file);
    // Decode from memory so libvips cannot hold a Windows file lock on the destination.
    const image = sharp(fs.readFileSync(dest));
    const width = widths[path.basename(file, '.webp')];
    if (width) image.resize({ width, withoutEnlargement: true });
    const bytes = await image.webp({ quality: 72, alphaQuality: 80 }).toBuffer();
    if (bytes.length < fs.statSync(dest).size) fs.writeFileSync(dest, bytes);
  }
}

async function buildTronoCommunication() {
  console.log('Building standalone MeN Trono Communication package (lightweight)...');

  if (!fs.existsSync(path.join(outDir, 'index.html'))) {
    throw new Error('out/index.html not found! Run npm run build first.');
  }

  // Clean and prepare output
  fs.rmSync(targetDir, { recursive: true, force: true });
  fs.mkdirSync(targetDir, { recursive: true });

  copyFiltered(outDir, targetDir);
  await compactCourt();

  // Measure total size
  let totalBytes = 0;
  function measure(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) measure(full);
      else totalBytes += fs.statSync(full).size;
    }
  }
  measure(targetDir);

  const mb = (totalBytes / (1024 * 1024)).toFixed(2);
  console.log(`MeN Trono Communication package generated successfully: ${mb} MB (target: ~14 MB)`);
  return { totalBytes, mb };
}

if (require.main === module) {
  buildTronoCommunication().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}

module.exports = { buildTronoCommunication, isGameAsset };
