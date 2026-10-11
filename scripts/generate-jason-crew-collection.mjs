import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { access, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const artifactRoot = path.join(repoRoot, 'generated-artifacts');
const outputRoot = path.join(artifactRoot, 'jason-crew');
const archivePath = path.join(artifactRoot, 'jasons-crew-mint-pack.zip');
const configPath = path.join(
  repoRoot,
  'artifacts/jason-sui-launch/src/data/jason-crew-collection.json',
);
const sourceImages = path.join(
  repoRoot,
  'artifacts/jason-sui-launch/src/assets/nft-characters',
);
const optionalFramePath = path.join(
  repoRoot,
  'attached_assets/generated_images/jason-crew-collectible-frame.png',
);

const config = JSON.parse(await readFile(configPath, 'utf8'));
const imageBaseUri = readFlag('--image-base-uri')
  ?? process.env.JASON_CREW_IMAGE_BASE_URI
  ?? 'ipfs://REPLACE_WITH_PINNED_IMAGE_CID';

if (!/^(ipfs:\/\/[a-zA-Z0-9._-]+|https:\/\/[^/]+\/\S*)$/.test(imageBaseUri)) {
  throw new Error('Image base URI must be an ipfs:// CID URI or an HTTPS URL.');
}

const characterImages = await Promise.all(config.characters.map(async (character) => {
  const imagePath = path.join(sourceImages, `nft-${character.slug}.jpg`);
  await access(imagePath);
  return { ...character, imagePath };
}));

if (config.rarities.reduce((sum, rarity) => sum + rarity.count, 0) !== config.maxSupply) {
  throw new Error('Rarity counts must add up to the configured collection supply.');
}

const imageDir = path.join(outputRoot, 'images');
const metadataDir = path.join(outputRoot, 'metadata');
const workDir = path.join(outputRoot, '.work');
await rm(outputRoot, { recursive: true, force: true });
await rm(archivePath, { force: true });
await mkdir(imageDir, { recursive: true });
await mkdir(metadataDir, { recursive: true });
await mkdir(workDir, { recursive: true });

const raritySlots = makeRaritySlots(config.rarities, config.maxSupply);
const imageEntries = [];
const seenStats = new Set();

for (let serial = 1; serial <= config.maxSupply; serial += 1) {
  const character = characterImages[(serial - 1) % characterImages.length];
  const rarity = raritySlots[(serial * 73) % config.maxSupply];
  const stats = deriveStats(serial, config.stats);
  const finish = config.finishes[(serial * 31 + 7) % config.finishes.length];
  const fileName = `${String(serial).padStart(4, '0')}.jpg`;
  const imageUri = `${imageBaseUri.replace(/\/+$/, '')}/${fileName}`;
  const attributes = [
    { trait_type: 'Character', value: character.name },
    { trait_type: 'Archetype', value: character.archetype },
    { trait_type: 'Rarity', value: rarity.name },
    { trait_type: 'Finish', value: finish },
    { trait_type: 'Power', value: stats.power, display_type: 'number' },
    { trait_type: 'Speed', value: stats.speed, display_type: 'number' },
    { trait_type: 'Stamina', value: stats.stamina, display_type: 'number' },
    { trait_type: 'Serial', value: serial, display_type: 'number' },
    { trait_type: 'Level', value: 1, display_type: 'number' },
  ];
  const metadata = {
    name: `${config.name} #${String(serial).padStart(4, '0')}`,
    description: `${character.name} is a ${character.archetype} from JASON'S CREW on Sui. RPG attributes are balanced at 150 total points. Rarity is collectible only; any effects in a future game depend on separately published rules.`,
    image: imageUri,
    image_url: imageUri,
    attributes,
    properties: {
      category: 'image',
      files: [{ type: 'image/jpeg', uri: imageUri }],
    },
  };

  const svgPath = path.join(workDir, `${String(serial).padStart(4, '0')}.svg`);
  const imagePath = path.join(imageDir, fileName);
  await writeFile(svgPath, buildOverlay({
    config,
    character,
    rarity,
    finish,
    serial,
    stats,
    uniqueSeed: serial * 7919,
  }));

  imageEntries.push({
    serial,
    imagePath,
    character,
    rarity,
    finish,
    stats,
    metadata,
    svgPath,
  });
  seenStats.add(`${stats.power}:${stats.speed}:${stats.stamina}`);
}

const frameAvailable = await access(optionalFramePath).then(() => true).catch(() => false);
if (!frameAvailable) {
  console.warn('Optional AI frame is not present; using the collection’s vector frame overlays.');
}

const chunkSize = 8;
for (let offset = 0; offset < imageEntries.length; offset += chunkSize) {
  const batch = imageEntries.slice(offset, offset + chunkSize);
  await Promise.all(batch.map(async (entry) => {
    const characterAccent = entry.character.accent;
    const args = [
      entry.character.imagePath,
      '-auto-orient',
      '-strip',
      '-resize', '512x512^',
      '-gravity', 'center',
      '-extent', '512x512',
      '-modulate', `100,${100 + (entry.serial % 17)},100`,
      '-background', 'none',
      entry.svgPath,
      '-compose', 'over',
      '-composite',
    ];
    if (frameAvailable) {
      args.push(optionalFramePath, '-resize', '512x512!', '-compose', 'over', '-composite');
    }
    args.push(
      '-strip',
      '-colorspace', 'sRGB',
      '-sampling-factor', '4:2:0',
      '-quality', '88',
      '-define', 'jpeg:optimize-coding=true',
      entry.imagePath,
    );
    await runCommand('magick', args);
    await writeFile(
      path.join(metadataDir, `${String(entry.serial).padStart(4, '0')}.json`),
      `${JSON.stringify(entry.metadata, null, 2)}\n`,
    );
    entry.sha256 = await hashFile(entry.imagePath);
  }));
  const completed = Math.min(offset + chunkSize, imageEntries.length);
  if (completed % 100 === 0 || completed === config.maxSupply) {
    console.log(`Rendered ${completed}/${config.maxSupply} NFTs`);
  }
}

await rm(workDir, { recursive: true, force: true });
const rarityCounts = Object.fromEntries(config.rarities.map(({ name }) => [name, 0]));
for (const entry of imageEntries) rarityCounts[entry.rarity.name] += 1;

const manifest = {
  collection: config.name,
  symbol: config.symbol,
  supply: config.maxSupply,
  imageBaseUri,
  generatedAt: new Date().toISOString(),
  imageDimensions: '512x512',
  imageFormat: 'image/jpeg',
  gameStats: {
    fields: ['Power', 'Speed', 'Stamina'],
    minimum: config.stats.minimum,
    maximum: config.stats.maximum,
    totalPerNFT: config.stats.total,
    balanceNote: 'Rarity does not increase stats. Game effects are not active until separately defined by the P2E game rules.',
    distinctStatCombinations: seenStats.size,
  },
  rarityCounts,
  characters: Object.fromEntries(
    characterImages.map(({ name }, index) => [name, Math.floor((config.maxSupply + characterImages.length - 1 - index) / characterImages.length)]),
  ),
  items: imageEntries.map(({ serial, imagePath, character, rarity, finish, stats, sha256 }) => ({
    serial,
    image: path.relative(outputRoot, imagePath).replaceAll(path.sep, '/'),
    sha256,
    character: character.name,
    archetype: character.archetype,
    rarity: rarity.name,
    finish,
    ...stats,
  })),
};

await writeFile(path.join(outputRoot, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
await writeFile(
  path.join(outputRoot, 'README.txt'),
  `JASON'S CREW / MINT ASSET PACK\n\n` +
  `Supply: ${config.maxSupply} items\n` +
  `Images: 512x512 JPEG, one unique framed/card image per serial\n` +
  `Metadata: one JSON file per item under metadata/\n` +
  `Image base URI used in the JSON: ${imageBaseUri}\n\n` +
  `Before minting, upload the complete images/ directory to an immutable public store such as IPFS. ` +
  `Then regenerate the package with --image-base-uri ipfs://<image-directory-CID> so every metadata image URI resolves. ` +
  `The placeholder URI is deliberately not a live image host. The Sui mint is not deployed or enabled by generating this pack.\n\n` +
  `Power, Speed, and Stamina are balanced to 150 combined points. Rarity is cosmetic; the game must publish its actual reward and progression rules separately.\n`,
);

await runCommand('zip', [
  '-q', '-r', '-9', archivePath, 'jason-crew',
], { cwd: artifactRoot });

console.log(JSON.stringify({
  archive: path.relative(repoRoot, archivePath),
  supply: manifest.supply,
  images: imageEntries.length,
  rarityCounts,
  distinctStatCombinations: seenStats.size,
  imageBaseUri,
}));

function readFlag(flag) {
  const index = process.argv.indexOf(flag);
  return index === -1 ? undefined : process.argv[index + 1];
}

function makeRaritySlots(rarities, total) {
  const slots = [];
  for (const rarity of rarities) {
    for (let index = 0; index < rarity.count; index += 1) slots.push(rarity);
  }
  if (slots.length !== total) throw new Error('Rarity slot count does not match supply.');
  return slots;
}

function deriveStats(serial, stats) {
  const power = stats.minimum + ((serial * stats.powerMultiplier + stats.powerOffset) % (stats.maximum - stats.minimum + 1));
  const speedMin = Math.max(stats.minimum, stats.total - stats.maximum - power);
  const speedMax = Math.min(stats.maximum, stats.total - stats.minimum - power);
  const speed = speedMin + ((serial * stats.speedMultiplier + stats.speedOffset) % (speedMax - speedMin + 1));
  const stamina = stats.total - power - speed;
  if (
    power < stats.minimum || power > stats.maximum
    || speed < stats.minimum || speed > stats.maximum
    || stamina < stats.minimum || stamina > stats.maximum
    || power + speed + stamina !== stats.total
  ) {
    throw new Error(`Invalid balanced RPG stats at serial ${serial}.`);
  }
  return { power, speed, stamina };
}

function buildOverlay({ config, character, rarity, finish, serial, stats, uniqueSeed }) {
  const safe = (value) => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');
  let state = uniqueSeed >>> 0;
  const random = () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4_294_967_296;
  };
  const accent = character.accent;
  const paths = Array.from({ length: 7 }, (_, index) => {
    const y = 92 + Math.round(random() * 265);
    const x = index % 2 === 0 ? 25 + Math.round(random() * 42) : 445 + Math.round(random() * 42);
    const bend = x < 256 ? x + 44 : x - 44;
    return `<path d="M${x} ${y} h${bend - x} l${Math.round((random() - 0.5) * 26)} ${Math.round(12 + random() * 26)}" fill="none" stroke="${accent}" stroke-width="${index % 2 ? 1 : 2}" stroke-opacity=".42"/>`;
  }).join('');
  const bars = [
    ['PWR', stats.power, '#ff6955'],
    ['SPD', stats.speed, '#67c7ff'],
    ['STA', stats.stamina, '#ddff3f'],
  ].map(([label, value, color], index) => {
    const left = 32 + index * 160;
    const width = Math.round((Number(value) / config.stats.maximum) * 116);
    return `<g><text x="${left}" y="486" fill="#a8b2d0" font-family="DejaVu Sans Mono,monospace" font-size="11">${label}</text><text x="${left + 118}" y="486" text-anchor="end" fill="#f7f8ff" font-family="DejaVu Sans Mono,monospace" font-size="12" font-weight="700">${value}</text><rect x="${left}" y="495" width="118" height="5" rx="2" fill="#ffffff" fill-opacity=".14"/><rect x="${left}" y="495" width="${width}" height="5" rx="2" fill="${color}"/></g>`;
  }).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
<defs>
  <linearGradient id="shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${accent}" stop-opacity=".18"/><stop offset=".58" stop-color="#030511" stop-opacity="0"/><stop offset="1" stop-color="#030511" stop-opacity=".46"/></linearGradient>
  <linearGradient id="panel" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#030511" stop-opacity=".91"/><stop offset="1" stop-color="#071023" stop-opacity=".97"/></linearGradient>
</defs>
<rect width="512" height="512" fill="url(#shade)"/>
${paths}
<path d="M14 72 V14 H72 M440 14 H498 V72 M14 440 V498 H72 M440 498 H498 V440" fill="none" stroke="${rarity.color}" stroke-width="3" stroke-opacity=".88"/>
<rect x="20" y="20" width="472" height="472" rx="8" fill="none" stroke="${accent}" stroke-width="1" stroke-opacity=".52"/>
<rect x="22" y="20" width="468" height="44" fill="#030511" fill-opacity=".67"/>
<text x="34" y="47" fill="#f7f8ff" font-family="DejaVu Sans Mono,monospace" font-size="12" letter-spacing="1.6" font-weight="700">${safe(config.name)}</text>
<text x="478" y="47" text-anchor="end" fill="${rarity.color}" font-family="DejaVu Sans Mono,monospace" font-size="12" font-weight="700">#${String(serial).padStart(4, '0')}</text>
 <rect x="22" y="379" width="468" height="133" fill="url(#panel)"/>
<path d="M22 379 H490" stroke="${rarity.color}" stroke-width="2"/>
<text x="34" y="405" fill="#f7f8ff" font-family="DejaVu Sans,Arial,sans-serif" font-size="19" font-weight="700">${safe(character.name)}</text>
<text x="477" y="402" text-anchor="end" fill="${rarity.color}" font-family="DejaVu Sans Mono,monospace" font-size="10" letter-spacing="1.2">${safe(rarity.name.toUpperCase())}</text>
<text x="34" y="423" fill="${accent}" font-family="DejaVu Sans Mono,monospace" font-size="10" letter-spacing="1">${safe(character.archetype.toUpperCase())} / ${safe(finish.toUpperCase())}</text>
${bars}
<text x="478" y="480" text-anchor="end" fill="#a8b2d0" font-family="DejaVu Sans Mono,monospace" font-size="8" letter-spacing="1">LEVEL 01</text>
</svg>`;
}

function runCommand(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: 'ignore', ...options });
    child.once('error', reject);
    child.once('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${command} failed with exit code ${code}.`));
    });
  });
}

async function hashFile(filePath) {
  const { readFile } = await import('node:fs/promises');
  return createHash('sha256').update(await readFile(filePath)).digest('hex');
}
