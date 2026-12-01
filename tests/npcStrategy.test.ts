import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planNpcClaims, getNpcStrategy, sellNpcGoods } from '../src/lib/npcStrategy';

const grid = (w: number, h: number) => Array.from({ length: h }, () => Array.from({ length: w }, () => ({ type: 'grass' as const, resources: [] as string[], walkable: true, claimedBy: undefined as string | undefined })));

test('High aggression claims six contiguous tiles in one turn', () => {
  const tiles = grid(20, 20);
  tiles[10][10].claimedBy = 'npc';
  const { claims, spent } = planNpcClaims(tiles as any, [{ x: 10, y: 10 }], 1000, [], getNpcStrategy('high'), { x: 10, y: 10 });
  assert.equal(claims.length, 6);
  assert.equal(spent, 30);
  const owned = new Set(['10,10']);
  for (const c of claims) {
    assert.ok([[1,0],[-1,0],[0,1],[0,-1]].some(([dx, dy]) => owned.has(`${c.x+dx},${c.y+dy}`)));
    owned.add(`${c.x},${c.y}`);
  }
});

test('Low aggression claims one tile per turn', () => {
  const tiles = grid(5, 5);
  tiles[2][2].claimedBy = 'npc';
  assert.equal(planNpcClaims(tiles as any, [{ x: 2, y: 2 }], 1000, [], getNpcStrategy('low'), { x: 2, y: 2 }).claims.length, 1);
});

test('NPCs sell gathered goods but keep placeable items', () => {
  const res = [{ id: 'wood', coinValue: 3 }, { id: 'hut', coinValue: 50, placeable: true }] as any;
  const out = sellNpcGoods([{ resourceId: 'wood', quantity: 4 }, { resourceId: 'hut', quantity: 1 }], res);
  assert.equal(out.earned, 12);
  assert.deepEqual(out.inventory, [{ resourceId: 'hut', quantity: 1 }]);
});
