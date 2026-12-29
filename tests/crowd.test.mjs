import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { Vector3 } from 'three';
import { ARCHIVES } from '../src/archives/data.js';
import { bakeLoops } from '../src/scene/crowd/bake.js';
import { castCrowd } from '../src/scene/crowd/cast.js';
import { FRAMES_PER_BEAT } from '../src/scene/crowd/bake.js';
import { createRig } from '../src/scene/crowd/rig.js';
import { CROWD, PILLARS } from '../src/scene/layout.js';
import { createRandom } from '../src/scene/random.js';
import { loadScan } from './scan.mjs';

const CLEARANCE = 0.1; // two joints closer than this belong to people inside each other
const BOOTH_BOX = { minX: -10.3, maxX: -9, minZ: -7.6, maxZ: -4.4 };
let bodies;

/** Where a joint is, in metres, at one frame of a loop, before the dancer is placed in the hall. */
function joint(rig, loop, frame, bone, out) {
  const m = frame * rig.count * 12 + bone * 12;
  const { x, y, z } = rig.bindPosition[bone];
  const at = (row) => ((loop.data[m + row] * x + loop.data[m + row + 1] * y + loop.data[m + row + 2] * z) / rig.metresPerUnit) + loop.data[m + row + 3];
  return out.set(at(0), at(4), at(8));
}

before(async () => {
  const scans = await Promise.all(['dancer_manuel', 'dancer_sophia'].map(async (name) => ({ name, ...await loadScan(name) })));
  const rigs = scans.map((scan) => createRig(scan.bones));
  const captures = new Map(scans.map((scan, i) => [scan.name, { clip: scan.clip, standing: rigs[i].standing }]));
  bodies = rigs.map((rig, i) => ({ name: scans[i].name, rig, loops: bakeLoops(rig, captures) }));
});

const everyLoop = () => bodies.flatMap(({ name, rig, loops }) =>
  [...loops.dances, ...loops.idle].map((loop) => ({ rig, loop, label: `${name}/${loop.name}` })));
const cast = () => castCrowd({
  bodies, boxes: [...PILLARS, BOOTH_BOX], random: createRandom(1989),
  keepClear: ARCHIVES.map(({ place: { position: [x, , z] } }) => ({ x, z, radius: 0.6 })),
});

test('every move stays inside the circle its dancer owns', () => {
  const p = new Vector3();
  everyLoop().forEach(({ rig, loop, label }) => {
    for (let f = 0; f < loop.frames; f += 1) {
      for (let b = 0; b < rig.count; b += 1) {
        joint(rig, loop, f, b, p);
        assert.ok(Math.hypot(p.x, p.z) <= loop.radius, `${label} frame ${f}: ${rig.bones[b].name} leaves its circle`);
      }
    }
  });
});

test('nobody sinks into the floor or floats', () => {
  const p = new Vector3();
  everyLoop().forEach(({ rig, loop, label }) => {
    const toes = ['ball_l', 'ball_r'].map((name) => rig.at(name));
    let lowest = Infinity;
    for (let f = 0; f < loop.frames; f += 1) {
      const low = Math.min(...toes.map((b) => joint(rig, loop, f, b, p).y));
      assert.ok(low > -0.03, `${label} frame ${f}: foot ${low.toFixed(3)} m under the floor`);
      lowest = Math.min(lowest, low);
    }
    assert.ok(lowest < 0.07, `${label}: never touches the floor (${lowest.toFixed(3)} m)`);
  });
});

test('loops have no visible seam', () => {
  const a = new Vector3();
  const b = new Vector3();
  everyLoop().forEach(({ rig, loop, label }) => {
    const step = (from, to) => Math.max(...rig.bones.map((_, i) => joint(rig, loop, from, i, a).distanceTo(joint(rig, loop, to, i, b))));
    let fastest = 0;
    for (let f = 1; f < loop.frames; f += 1) fastest = Math.max(fastest, step(f - 1, f));
    const seam = step(loop.frames - 1, 0);
    assert.ok(seam <= fastest * 1.25 + 0.01, `${label}: jumps ${(seam * 100).toFixed(1)} cm at the seam`);
  });
});

test('the crowd is big, varied, and always the same', () => {
  const people = cast();
  assert.ok(people.length >= 0.95 * (CROWD.dancers + CROWD.watchers), `only ${people.length} people found room`);
  const moves = new Set(people.flatMap((d) => d.repertoire.map((l) => l.name)));
  assert.ok(moves.size >= 12, `only ${moves.size} different moves`);
  people.filter((d) => !d.idle).forEach((d) => assert.ok(d.repertoire.length >= 4, 'a dancer knows fewer than four moves'));
  assert.deepEqual(cast().map(({ x, z }) => [x, z]), people.map(({ x, z }) => [x, z]));
});

test('circles never overlap', () => {
  const people = cast();
  people.forEach((a, i) => people.slice(i + 1).forEach((b) => {
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= a.radius + b.radius);
  }));
});

test('no dancer passes through another, whatever they dance', () => {
  const people = cast();
  const random = createRandom(7);
  const p = new Vector3();
  for (let moment = 0; moment < 60; moment += 1) {
    const joints = people.map((d) => {
      const loop = random.pick(d.repertoire);
      const frame = Math.floor(random.next() * loop.beats * FRAMES_PER_BEAT);
      const [sin, cos] = [Math.sin(d.yaw), Math.cos(d.yaw)];
      return d.body.rig.bones.map((_, b) => {
        joint(d.body.rig, loop, frame, b, p);
        const [x, z] = [p.x * d.widthScale, p.z * d.widthScale];
        return [d.x + cos * x + sin * z, p.y * d.heightScale, d.z - sin * x + cos * z];
      });
    });
    people.forEach((a, i) => people.forEach((b, k) => {
      if (k <= i || Math.hypot(a.x - b.x, a.z - b.z) > 2) return;
      joints[i].forEach((u) => joints[k].forEach((v) => {
        assert.ok(Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]) > CLEARANCE, `dancers ${i} and ${k} touch`);
      }));
    }));
  }
});
