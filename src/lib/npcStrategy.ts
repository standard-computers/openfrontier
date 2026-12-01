import { InventorySlot, MapTile, NPC, Resource, TILE_TYPES, calculateTileValue } from '@/types/game';
import { NpcAggression, normalizeNpcAggression } from '@/lib/npcAggression';

export type Pos = { x: number; y: number };

export interface NpcStrategy {
  claimsPerTurn: number; // Max contiguous tiles bought per turn
  buildChance: number; // Chance per turn to buy and place a building/item
  coinReserve: number; // Coins kept back from land purchases for building
}

const STRATEGIES: Record<NpcAggression, NpcStrategy> = {
  low: { claimsPerTurn: 1, buildChance: 0.05, coinReserve: 40 },
  medium: { claimsPerTurn: 3, buildChance: 0.12, coinReserve: 25 },
  high: { claimsPerTurn: 6, buildChance: 0.25, coinReserve: 10 },
};

export const getNpcStrategy = (aggression?: NpcAggression): NpcStrategy =>
  STRATEGIES[normalizeNpcAggression(aggression)];

const WALKABLE = new Map(TILE_TYPES.map(t => [t.type, t.walkable]));
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const key = (x: number, y: number) => `${x},${y}`;

const isClaimable = (tile: MapTile | undefined) =>
  !!tile && !tile.claimedBy && (WALKABLE.get(tile.type) ?? tile.walkable);

/** Unclaimed walkable tiles touching owned land, scored so NPCs grow compact blobs and favor resources. */
export const getFrontier = (tiles: MapTile[][], owned: Pos[], resources: Resource[], limit = 400) => {
  const seen = new Set<string>();
  const out: { x: number; y: number; score: number; cost: number }[] = [];
  for (const o of owned) {
    for (const [dx, dy] of DIRS) {
      const x = o.x + dx, y = o.y + dy;
      const k = key(x, y);
      if (seen.has(k)) continue;
      seen.add(k);
      const tile = tiles[y]?.[x];
      if (!isClaimable(tile)) continue;
      const ownerId = tiles[o.y][o.x].claimedBy;
      const ownedNeighbors = DIRS.filter(([ax, ay]) => tiles[y + ay]?.[x + ax]?.claimedBy === ownerId).length;
      const cost = calculateTileValue(tile!, resources);
      out.push({ x, y, cost, score: ownedNeighbors * 10 + tile!.resources.length * 4 - cost * 0.2 + Math.random() * 3 });
      if (out.length >= limit) return out;
    }
  }
  return out;
};

/** Claim up to `count` contiguous tiles the NPC can afford. Mutates nothing; returns claimed positions in order. */
export const planNpcClaims = (
  tiles: MapTile[][], owned: Pos[], coins: number, resources: Resource[], strategy: NpcStrategy, start: Pos,
): { claims: Pos[]; spent: number } => {
  const claims: Pos[] = [];
  let spent = 0;
  const taken = new Set<string>();
  if (owned.length === 0) {
    const tile = tiles[start.y]?.[start.x];
    if (!isClaimable(tile)) return { claims, spent };
    const cost = calculateTileValue(tile!, resources);
    if (cost > coins) return { claims, spent };
    claims.push(start); spent += cost; taken.add(key(start.x, start.y));
  }
  let frontierOwned = [...owned, ...claims];
  while (claims.length < strategy.claimsPerTurn) {
    const frontier = getFrontier(tiles, frontierOwned, resources)
      .filter(f => !taken.has(key(f.x, f.y)) && f.cost + spent <= coins - (owned.length > 0 ? strategy.coinReserve : 0))
      .sort((a, b) => b.score - a.score);
    // Treat tiles taken this turn as owned for adjacency
    const pick = frontier[0];
    if (!pick) break;
    claims.push({ x: pick.x, y: pick.y }); spent += pick.cost; taken.add(key(pick.x, pick.y));
    frontierOwned = [{ x: pick.x, y: pick.y }, ...frontierOwned.slice(0, 200)];
  }
  return { claims, spent };
};

/** Sell gathered goods (non-placeable stock) to fund expansion. */
export const sellNpcGoods = (inventory: InventorySlot[], resources: Resource[]) => {
  let earned = 0;
  const kept: InventorySlot[] = [];
  for (const slot of inventory) {
    const r = slot.resourceId ? resources.find(res => res.id === slot.resourceId) : undefined;
    if (r && !r.placeable && slot.quantity > 0) earned += (r.coinValue || 0) * slot.quantity;
    else kept.push(slot);
  }
  return { inventory: kept, earned };
};

const isSingleTile = (r: Resource) => (r.tileWidth ?? 1) <= 1 && (r.tileHeight ?? 1) <= 1;

/** Choose an affordable 1x1 placeable item to build, preferring housing and producers. */
export const pickNpcBuild = (resources: Resource[], coins: number): Resource | null => {
  const options = resources.filter(r => r.placeable && isSingleTile(r) && (r.coinValue || 0) > 0 && (r.coinValue || 0) <= coins);
  if (options.length === 0) return null;
  const weight = (r: Resource) => 1 + (r.holdsPeople ? 4 : 0) + (r.producesResource ? 3 : 0);
  const total = options.reduce((s, r) => s + weight(r), 0);
  let roll = Math.random() * total;
  for (const r of options) { roll -= weight(r); if (roll <= 0) return r; }
  return options[options.length - 1];
};

export const isEmptyOwnedTile = (tile: MapTile | undefined, ownerId: string) =>
  !!tile && tile.claimedBy === ownerId && tile.resources.length === 0 && (WALKABLE.get(tile.type) ?? tile.walkable);

