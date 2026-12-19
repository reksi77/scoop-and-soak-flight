// Scoop & Soak — Canyon Fireline: hands the finished flight game to the grader.
// The playable game is the static, offline game/ folder beside this file; this
// program copies game/ and screenshots/ into the output directory and writes
// dossier.json (the summary the judge reads) with the vendored make.fun library.
// Locally:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const rootDir = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Caps published for this bounty: dossier text budget, at most four screenshots
// of 256 KiB each, and the game/ tree limits.
const dossierCaps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyTreeIntoOutput(name: string): void {
  const from = join(rootDir, name);
  if (existsSync(from)) cpSync(from, join(outputDir, name), { recursive: true });
}

function countFiles(dir: string): number {
  let total = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    total += entry.isDirectory() ? countFiles(join(dir, entry.name)) : 1;
  }
  return total;
}

mkdirSync(outputDir, { recursive: true });
copyTreeIntoOutput('game');
copyTreeIntoOutput('screenshots');

// Fail loudly and locally on the two mistakes a pilot can actually make here —
// wrong screenshot count, or a screenshot over the 256 KiB cap — instead of
// leaving the refusal to be discovered inside the dossier builder.
const shotDir = join(rootDir, 'screenshots');
const shotNames = existsSync(shotDir)
  ? readdirSync(shotDir).filter((f) => /\.(png|jpe?g)$/i.test(f)).sort()
  : [];
if (shotNames.length < 3 || shotNames.length > 4) {
  console.error(`scoop-and-soak: need 3-4 screenshots, found ${shotNames.length}`);
  process.exit(1);
}
for (const shot of shotNames) {
  const bytes = statSync(join(shotDir, shot)).size;
  if (bytes > dossierCaps.screenshots.max_bytes) {
    console.error(`scoop-and-soak: ${shot} is ${bytes} bytes, over the ${dossierCaps.screenshots.max_bytes} cap`);
    process.exit(1);
  }
}

try {
  const dossier = buildDossier(outputDir, dossierCaps);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  const shots = existsSync(join(outputDir, 'screenshots'))
    ? readdirSync(join(outputDir, 'screenshots')).filter((f) => /\.(png|jpe?g)$/i.test(f)).sort()
    : [];
  console.log(`scoop-and-soak: dossier ${dossier.length} bytes, ${countFiles(join(outputDir, 'game'))} game files, screenshots: ${shots.join(', ')}`);
  for (const shot of shots) {
    console.log(`  ${shot} ${statSync(join(outputDir, 'screenshots', shot)).size} bytes`);
  }
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`scoop-and-soak refused: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
