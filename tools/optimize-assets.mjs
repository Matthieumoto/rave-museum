// Convert raw assets (assets/) into web-ready GLBs (public/models/) and textures (public/textures/).
// Usage: npm run assets
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';

const RAW = 'assets';
const OUT_MODELS = 'public/models';
const OUT_TEX = 'public/textures';
const OUT_HDRI = 'public/hdri';
const CLI = join('node_modules', '.bin', process.platform === 'win32' ? 'gltf-transform.cmd' : 'gltf-transform');

// Texture size per asset: the warehouse is seen up close, small props are not.
const SKETCHFAB = {
  'abandoned_warehouse_-_interior_scene.glb': { out: 'warehouse.glb', size: 2048 },
  'technics_sl-1210mk2.glb': { out: 'technics.glb', size: 1024 },
  'dj_mixer_desk.glb': { out: 'mixer.glb', size: 1024 },
  'subwoofer_stage_speaker.glb': { out: 'subwoofer.glb', size: 1024 },
  'pa_concert_speaker_-_clean.glb': { out: 'pa_speaker.glb', size: 1024 },
  'moving_head_beam_high_poly.glb': { out: 'moving_head.glb', size: 1024 },
  'square_truss_straight_segment_21.glb': { out: 'truss.glb', size: 512 },
  'industrial_work_light.glb': { out: 'work_light.glb', size: 1024 },
  'glass_bottles.glb': { out: 'bottles.glb', size: 1024 },
  'manuel_animated_001_-_3d_dancing_man.glb': { out: 'dancer_manuel.glb', size: 1024, animated: true },
  'sophia_animated_003_-_animated_3d_woman.glb': { out: 'dancer_sophia.glb', size: 1024, animated: true },
};

function run(args) {
  execFileSync(CLI, args, { stdio: ['ignore', 'ignore', 'inherit'], shell: process.platform === 'win32' });
}

function optimize(input, output, { size, animated = false }) {
  const tmp = `${output}.tmp.glb`;
  // Older Sketchfab exports use spec/gloss materials, which three.js no longer reads.
  run(['metalrough', input, tmp]);
  const args = ['optimize', tmp, output, '--texture-compress', 'webp', '--texture-size', String(size),
    '--compress', 'meshopt', '--simplify', 'false'];
  // Keep skinned characters intact: no instancing, no joining of skinned meshes.
  if (animated) args.push('--instance', 'false', '--join', 'false');
  run(args);
  rmSync(tmp);
}

function sizeMb(path) {
  return (statSync(path).size / 1e6).toFixed(1);
}

function copyDir(src, dst) {
  if (!existsSync(src)) { console.warn(`skip missing ${src}`); return; }
  mkdirSync(dst, { recursive: true });
  for (const f of readdirSync(src)) copyFileSync(join(src, f), join(dst, f));
}

function main() {
  for (const dir of [OUT_MODELS, OUT_TEX, OUT_HDRI]) mkdirSync(dir, { recursive: true });

  for (const [src, opts] of Object.entries(SKETCHFAB)) {
    const input = join(RAW, 'sketchfab', src);
    if (!existsSync(input)) { console.warn('missing', input); continue; }
    const output = join(OUT_MODELS, opts.out);
    optimize(input, output, opts);
    console.log(`${opts.out.padEnd(26)} ${sizeMb(input)} Mo -> ${sizeMb(output)} Mo`);
  }

  for (const name of existsSync(join(RAW, 'models')) ? readdirSync(join(RAW, 'models')) : []) {
    const input = join(RAW, 'models', name, `${name}.gltf`);
    if (!existsSync(input)) continue;
    const output = join(OUT_MODELS, `ph_${name.toLowerCase()}.glb`);
    optimize(input, output, { size: 1024 });
    console.log(`${basename(output).padEnd(26)} -> ${sizeMb(output)} Mo`);
  }

  // three.js reads the 2K JPG maps and the HDR files directly.
  for (const name of existsSync(join(RAW, 'textures')) ? readdirSync(join(RAW, 'textures')) : []) copyDir(join(RAW, 'textures', name), join(OUT_TEX, name));
  copyDir(join(RAW, 'hdri'), OUT_HDRI);
  console.log('textures + hdri copied');
}

main();
