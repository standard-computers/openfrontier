import { useEffect, useCallback, useRef } from 'react';
import { GameWorld, NPC, WorldMap, Resource, InventorySlot, calculateTileValue, TILE_TYPES, isAdjacentToOwnedLand, ownsAnyTile } from '@/types/game';

import { getNpcActionInterval } from '@/lib/npcAggression';
import { gatherTileResource, getWorldGameHour } from '@/lib/resourceProduction';
import { getNpcStrategy, planNpcClaims, sellNpcGoods, pickNpcBuild, isEmptyOwnedTile, Pos } from '@/lib/npcStrategy';
import type { NpcAggression } from '@/lib/npcAggression';
import { addToInventory } from '@/types/game';
const NPC_CLAIM_CHANCE = 0.3; // 30% chance to claim a tile when possible
const NPC_GATHER_CHANCE = 0.5; // 50% chance to gather resources
const NPC_MOVE_CHANCE = 0.7; // 70% chance to move
const NPC_GATHER_RADIUS = 12; // Only look for gatherable owned tiles near the NPC

const WALKABLE_BY_TYPE = new Map(TILE_TYPES.map(t => [t.type, t.walkable]));

interface UseNPCBehaviorProps {
  world: GameWorld;
  setWorld: React.Dispatch<React.SetStateAction<GameWorld>>;
  saveMapData: (mapData?: WorldMap) => Promise<void>;
}

export const useNPCBehavior = ({ world, setWorld, saveMapData }: UseNPCBehaviorProps) => {
  const lastUpdateRef = useRef<number>(0);
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestMapRef = useRef(world.map);
  const saveMapDataRef = useRef(saveMapData);
  latestMapRef.current = world.map;
  saveMapDataRef.current = saveMapData;

  // Find adjacent walkable tiles
  const getAdjacentTiles = useCallback((x: number, y: number, map: WorldMap): { x: number; y: number }[] => {
    const directions = [
      { dx: 0, dy: -1 }, // north
      { dx: 0, dy: 1 },  // south
      { dx: 1, dy: 0 },  // east
      { dx: -1, dy: 0 }, // west
    ];
    
    return directions
      .map(({ dx, dy }) => ({ x: x + dx, y: y + dy }))
      .filter(pos => {
        if (pos.x < 0 || pos.x >= map.width || pos.y < 0 || pos.y >= map.height) return false;
        const tile = map.tiles[pos.y][pos.x];
        return WALKABLE_BY_TYPE.get(tile.type) ?? tile.walkable;
      });
  }, []);

  // Get unclaimed tiles near NPC
  const getNearbyUnclaimedTiles = useCallback((npc: NPC, map: WorldMap, radius: number = 3): { x: number; y: number }[] => {
    const tiles: { x: number; y: number }[] = [];
    
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const x = npc.position.x + dx;
        const y = npc.position.y + dy;
        
        if (x < 0 || x >= map.width || y < 0 || y >= map.height) continue;
        
        const tile = map.tiles[y][x];
        const isWalkable = WALKABLE_BY_TYPE.get(tile.type) ?? tile.walkable;
        
        const adjacencyOk = !ownsAnyTile(map.tiles, npc.id) || isAdjacentToOwnedLand(map.tiles, x, y, npc.id);
        if (isWalkable && !tile.claimedBy && adjacencyOk) {
          tiles.push({ x, y });
        }
      }
    }
    
    return tiles;
  }, []);

  // NPC claims a tile
  const npcClaimTile = useCallback((npc: NPC, x: number, y: number, map: WorldMap, resources: Resource[]): {
    newNpc: NPC;
    newTiles: WorldMap['tiles'];
    collected: string[];
  } | null => {
    const tile = map.tiles[y]?.[x];
    if (!tile || tile.claimedBy) return null;
    // Claims must touch land the NPC already owns (unless it owns none yet)
    if (ownsAnyTile(map.tiles, npc.id) && !isAdjacentToOwnedLand(map.tiles, x, y, npc.id)) return null;
    
    const tileValue = calculateTileValue(tile, resources);
    if (npc.coins < tileValue) return null;
    
    const collected = [...tile.resources];
    
    // Copy only the affected row instead of cloning the entire map
    const newTiles = [...map.tiles];
    const newRow = [...newTiles[y]];
    newRow[x] = { ...tile, claimedBy: npc.id, resources: [] };
    newTiles[y] = newRow;
    
    // Add collected resources to NPC inventory
    let newInventory = [...npc.inventory];
    for (const resourceId of collected) {
      let slotIndex = newInventory.findIndex(s => s.resourceId === resourceId && s.quantity < 99);
      if (slotIndex === -1) {
        slotIndex = newInventory.findIndex(s => !s.resourceId);
      }
      if (slotIndex !== -1) {
        if (newInventory[slotIndex].resourceId === resourceId) {
          newInventory[slotIndex] = { ...newInventory[slotIndex], quantity: newInventory[slotIndex].quantity + 1 };
        } else {
          newInventory[slotIndex] = { resourceId, quantity: 1 };
        }
      }
    }
    
    return {
      newNpc: {
        ...npc,
        coins: npc.coins - tileValue,
        inventory: newInventory,
      },
      newTiles,
      collected,
    };
  }, []);

  // NPC gathers from a tile they own
  const npcGatherFromTile = useCallback((npc: NPC, map: WorldMap): {
    newNpc: NPC;
    newTiles: WorldMap['tiles'];
  } | null => {
    // Find tiles owned by this NPC with resources
    const ownedTilesWithResources: { x: number; y: number; resources: string[] }[] = [];
    
    const minY = Math.max(0, npc.position.y - NPC_GATHER_RADIUS);
    const maxY = Math.min(map.height - 1, npc.position.y + NPC_GATHER_RADIUS);
    const minX = Math.max(0, npc.position.x - NPC_GATHER_RADIUS);
    const maxX = Math.min(map.width - 1, npc.position.x + NPC_GATHER_RADIUS);
    
    for (let y = minY; y <= maxY; y++) {
      const row = map.tiles[y];
      if (!row) continue;
      for (let x = minX; x <= maxX; x++) {
        const tile = row[x];
        if (tile && tile.claimedBy === npc.id && tile.resources.length > 0) {
          ownedTilesWithResources.push({ x, y, resources: tile.resources });
        }
      }
    }
    
    if (ownedTilesWithResources.length === 0) return null;
    
    // Pick a random tile to gather from
    const targetTile = ownedTilesWithResources[Math.floor(Math.random() * ownedTilesWithResources.length)];
    const resourceToGather = targetTile.resources[0];
    
    // Copy only the affected row instead of cloning the entire map
    const newTiles = [...map.tiles];
    const gatherRow = [...newTiles[targetTile.y]];
    const gatherTile = gatherRow[targetTile.x];
    const gathered = gatherTileResource(gatherTile, resourceToGather);
    gatherRow[targetTile.x] = gathered.tile;
    newTiles[targetTile.y] = gatherRow;
    
    // Add to inventory
    const newInventory = [...npc.inventory];
    addToInventory(newInventory, resourceToGather, gathered.quantity);
    
    return {
      newNpc: { ...npc, inventory: newInventory },
      newTiles,
    };
  }, []);

  // NPC moves to an adjacent tile
  const npcMove = useCallback((npc: NPC, map: WorldMap): NPC => {
    const adjacentTiles = getAdjacentTiles(npc.position.x, npc.position.y, map);
    if (adjacentTiles.length === 0) return npc;
    
    // Prefer moving towards unclaimed tiles or tiles with resources
    const preferredTiles = adjacentTiles.filter(pos => {
      const tile = map.tiles[pos.y][pos.x];
      return !tile.claimedBy || tile.resources.length > 0;
    });
    
    const targetTiles = preferredTiles.length > 0 ? preferredTiles : adjacentTiles;
    const newPos = targetTiles[Math.floor(Math.random() * targetTiles.length)];
    
    return { ...npc, position: newPos };
  }, [getAdjacentTiles]);

  // Owned-tile index per NPC, rebuilt periodically and extended as claims happen
  const ownedRef = useRef<{ builtAt: number; byNpc: Record<string, Pos[]> }>({ builtAt: 0, byNpc: {} });
  const getOwnedIndex = useCallback((map: WorldMap, npcs: NPC[]) => {
    const now = Date.now();
    if (now - ownedRef.current.builtAt < 10000) return ownedRef.current.byNpc;
    const ids = new Set(npcs.map(n => n.id));
    const byNpc: Record<string, Pos[]> = {};
    npcs.forEach(n => { byNpc[n.id] = []; });
    for (let y = 0; y < map.height; y++) {
      const row = map.tiles[y];
      for (let x = 0; x < map.width; x++) {
        const c = row[x]?.claimedBy;
        if (c && ids.has(c)) byNpc[c].push({ x, y });
      }
    }
    ownedRef.current = { builtAt: now, byNpc };
    return byNpc;
  }, []);

  // Process one NPC's turn: sell goods -> expand territory -> build -> gather -> move
  const processNPCTurn = useCallback((npc: NPC, currentMap: WorldMap, resources: Resource[], owned: Pos[], aggression: NpcAggression | undefined, gameHour: number): {
    npc: NPC;
    mapTiles?: WorldMap['tiles'];
  } => {
    const strategy = getNpcStrategy(aggression);
    let updatedNpc: NPC = { ...npc, lastActionTime: Date.now() };
    let tiles = currentMap.tiles;
    let changed = false;
    // Drop stale entries (lost via negotiations)
    for (let i = owned.length - 1; i >= 0; i--) {
      if (tiles[owned[i].y]?.[owned[i].x]?.claimedBy !== npc.id) owned.splice(i, 1);
    }

    // 1. Sell gathered goods for income
    const sold = sellNpcGoods(updatedNpc.inventory, resources);
    if (sold.earned > 0) updatedNpc = { ...updatedNpc, coins: updatedNpc.coins + sold.earned, inventory: sold.inventory };

    // 2. Expand contiguously
    const plan = planNpcClaims(tiles, owned, updatedNpc.coins, resources, strategy, updatedNpc.position);
    if (plan.claims.length > 0) {
      tiles = [...tiles];
      const inventory = [...updatedNpc.inventory];
      for (const c of plan.claims) {
        const row = tiles[c.y] === currentMap.tiles[c.y] ? [...tiles[c.y]] : tiles[c.y];
        const tile = row[c.x];
        for (const res of tile.resources) addToInventory(inventory, res, 1);
        row[c.x] = { ...tile, claimedBy: npc.id, resources: [] };
        tiles[c.y] = row;
        owned.push(c);
      }
      const last = plan.claims[plan.claims.length - 1];
      updatedNpc = { ...updatedNpc, coins: updatedNpc.coins - plan.spent, inventory, position: last };
      changed = true;
    }

    // 3. Buy and place a building on an empty owned tile
    if (owned.length > 0 && Math.random() < strategy.buildChance) {
      const build = pickNpcBuild(resources, updatedNpc.coins);
      if (build) {
        for (let tries = 0; tries < 8; tries++) {
          const spot = owned[Math.floor(Math.random() * owned.length)];
          const tile = tiles[spot.y]?.[spot.x];
          if (!isEmptyOwnedTile(tile, npc.id)) continue;
          if (!changed) tiles = [...tiles];
          const row = tiles[spot.y] === currentMap.tiles[spot.y] ? [...tiles[spot.y]] : tiles[spot.y];
          row[spot.x] = {
            ...tile!,
            resources: [build.id],
            placedResources: [build.id],
            ...(build.producesResource ? { resourceProductionHour: { [build.id]: gameHour } } : {}),
          };
          tiles[spot.y] = row;
          updatedNpc = { ...updatedNpc, coins: updatedNpc.coins - (build.coinValue || 0) };
          changed = true;
          break;
        }
      }
    }
    if (changed) return { npc: updatedNpc, mapTiles: tiles };

    // 4. Gather from owned tiles
    if (Math.random() < NPC_GATHER_CHANCE) {
      const gatherResult = npcGatherFromTile(updatedNpc, currentMap);
      if (gatherResult) return { npc: gatherResult.newNpc, mapTiles: gatherResult.newTiles };
    }

    // 5. Move around
    if (Math.random() < NPC_MOVE_CHANCE) updatedNpc = npcMove(updatedNpc, currentMap);
    return { npc: updatedNpc };
  }, [npcGatherFromTile, npcMove]);

  // Main NPC behavior loop
  useEffect(() => {
    if (!world.enableNpcs || !world.npcs || world.npcs.length === 0) return;
    const actionInterval = getNpcActionInterval(world.npcAggression);
    
    const interval = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (now - lastUpdateRef.current < actionInterval) return;
      lastUpdateRef.current = now;
      
      setWorld(prev => {
        if (!prev.enableNpcs || !prev.npcs || prev.npcs.length === 0) return prev;
        
        let currentMap = prev.map;
        const updatedNpcs: NPC[] = [];
        let mapChanged = false;
        
        const ownedIndex = getOwnedIndex(prev.map, prev.npcs);
        const gameHour = getWorldGameHour(prev.createdAt);
        for (const npc of prev.npcs) {
          if (!ownedIndex[npc.id]) ownedIndex[npc.id] = [];
          const result = processNPCTurn(npc, currentMap, prev.resources, ownedIndex[npc.id], prev.npcAggression, gameHour);
          updatedNpcs.push(result.npc);
          
          if (result.mapTiles) {
            currentMap = { ...currentMap, tiles: result.mapTiles };
            mapChanged = true;
          }
        }
        
        // Schedule a save if map changed
        if (mapChanged) {
          // A trailing debounce would never flush at faster aggression levels.
          if (!saveTimeoutRef.current) {
            saveTimeoutRef.current = setTimeout(() => {
              saveTimeoutRef.current = null;
              void saveMapDataRef.current(latestMapRef.current);
            }, 2000);
          }
        }
        
        return {
          ...prev,
          npcs: updatedNpcs,
          map: currentMap,
        };
      });
    }, 500); // Poll at the fastest supported action interval.
    
    return () => {
      clearInterval(interval);
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
        saveTimeoutRef.current = null;
      }
    };
  }, [world.enableNpcs, world.npcs?.length, world.npcAggression, processNPCTurn, getOwnedIndex, setWorld]);

  return null;
};
