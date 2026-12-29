import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { WALLS } from '../src/scene/layout.js';
import { distanceToWall } from '../src/scene/lasers.js';
import { pushOut } from '../src/scene/crowd/packing.js';
import { kickAt, showAt } from '../src/scene/show.js';

const beatOfBar = (bar) => bar * 4 + 0.01;

test('the night runs drop, groove, breakdown, build, then drops again', () => {
  const sections = [0, 8, 12, 14, 16].map((bar) => showAt(beatOfBar(bar)).section);
  assert.deepEqual(sections, ['drop', 'groove', 'breakdown', 'build', 'drop']);
});

test('the kick is silent in the breakdown and just before the drop', () => {
  assert.ok(kickAt(beatOfBar(0)) > 0.9);
  assert.equal(kickAt(beatOfBar(12)), 0);
  assert.equal(kickAt(63.5), 0);
  assert.ok(kickAt(64.01) > 0.9);
});

test('beams stop on the walls', () => {
  const origin = new Vector3(0, 2, -6);
  assert.ok(Math.abs(distanceToWall(origin, new Vector3(1, 0, 0)) - WALLS.maxX) < 1e-9);
  assert.ok(Math.abs(distanceToWall(origin, new Vector3(0, -1, 0)) - 2) < 1e-9);
});

test('the visitor is pushed out of solid things', () => {
  const box = { minX: 0, maxX: 1, minZ: 0, maxZ: 1 };
  const inside = pushOut({ x: 0.9, z: 0.5 }, 0.3, [box]);
  assert.ok(Math.abs(inside.x - 1.3) < 1e-9);
  const beside = pushOut({ x: 1.1, z: 0.5 }, 0.3, [box]);
  assert.ok(Math.abs(beside.x - 1.3) < 1e-9);
  assert.deepEqual(pushOut({ x: 3, z: 3 }, 0.3, [box]), { x: 3, z: 3 });
});
