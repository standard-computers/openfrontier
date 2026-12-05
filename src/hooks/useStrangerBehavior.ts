import { useEffect, useCallback, useRef } from 'react';
import { GameWorld, Stranger, WorldMap, Resource, TILE_TYPES, MAX_HEALTH, calculateTileValue, StrangerAllegiance, Sovereignty } from '@/types/game';
import { generateCitizenName } from '@/lib/citizenNames';
import { getCitizenGatherEarnings, getCitizenTerritoryAttraction, returnUnpledgedToUnclaimed } from '@/lib/citizenEconomy';
import { buildCitizenBuildingIndex, countBuildingOccupants, maybeExitBuilding, moveCitizenIntoBuilding, preferOutdoorTargets, reconcileCitizenBuildings, type CitizenBuildingIndex } from '@/lib/citizenBuildings';
import { countPledgedCitizens, getSovereigntyPopulationLimits, hasPledgeRoom, reconcilePledgePopulation, updatePledgeCounts } from '@/lib/citizenPopulation';
import { gatherTileResource } from '@/lib/resourceProduction';
import { addToInventory } from '@/types/game';
import { applyCitizenHunger, canCitizenGatherHere, consumeCitizenFood, findCitizenFoodStep, getFreeFoodId } from '@/lib/citizenFood';
import { removeDeadCitizens } from '@/lib/citizenDeath';
import { getWorldGameHour } from '@/lib/resourceProduction';

const STRANGER_ACTION_INTERVAL = 3000; // Strangers act every 3 seconds (slower than NPCs)
const STRANGER_GATHER_CHANCE = 0.4; // 40% chance to gather resources
const STRANGER_MOVE_CHANCE = 0.8; // 80% chance to move (they wander more)
const STRANGER_ALLEGIANCE_CHANCE = 0.05; // 5% chance per tick to evaluate allegiance
const ALLEGIANCE_VALUE_THRESHOLD = 100; // Minimum territory value to attract allegiance
const ALLEGIANCE_MIN_TILES = 10;
const HAPPINESS_LOVE_THRESHOLD = 70; // Both partners must be at least this happy
const BIRTH_CHANCE = 0.15; // Chance per tick that a happy couple has a child
const BIRTH_COOLDOWN_MS = 120000; // 2 minutes between children for a couple
const MAX_POPULATION = 5000; // Sovereignty must control at least this many tiles before strangers pledge

interface SovereigntyInfo {
  userId: string;
  username: string;
  sovereignty: Sovereignty;
  totalValue: number;
  tileCount: number;
  /** Sample of claimed tile positions (used to return pledged strangers home) */
  territoryPositions: { x: number; y: number }[];
  resourceTiles: number;
}

interface UseStrangerBehaviorProps {
  world: GameWorld;
  setWorld: React.Dispatch<React.SetStateAction<GameWorld>>;
  saveMapData: (mapData?: WorldMap) => Promise<void>;
  memberSovereignties?: Map<string, { username: string; sovereignty?: Sovereignty }>;
}

const WALKABLE_BY_TYPE = new Map(TILE_TYPES.map(t => [t.type, t.walkable]));

// Strangers are land-bound citizens: water is never walkable for them,
// even if a tile's stored walkable flag says otherwise.
const isStrangerWalkable = (tile: WorldMap['tiles'][number][number] | undefined): boolean =>
  !!tile && tile.type !== 'water' && (WALKABLE_BY_TYPE.get(tile.type) ?? tile.walkable);
const SOVEREIGNTY_CACHE_MS = 15000; // Re-scan the map for territory values at most this often

export const useStrangerBehavior = ({ world, setWorld, saveMapData, memberSovereignties }: UseStrangerBehaviorProps) => {
  const latestStrangerMapRef = useRef<WorldMap | null>(null);
  const lastUpdateRef = useRef<number>(0);
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sovereigntyCacheRef = useRef<{ at: number; data: SovereigntyInfo[] } | null>(null);
  const buildingCacheRef = useRef<{ tiles: WorldMap['tiles']; resources: Resource[]; index: CitizenBuildingIndex } | null>(null);

  // Calculate sovereignty values from map claims
  const calculateSovereigntyValues = useCallback((map: WorldMap, resources: Resource[]): SovereigntyInfo[] => {
    if (!memberSovereignties || memberSovereignties.size === 0) return [];
    
    // Calculate total value for each claimant
    const claimValues = new Map<string, { totalValue: number; tileCount: number; resourceTiles: number; positions: { x: number; y: number }[] }>();
    
    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        const tile = map.tiles[y]?.[x];
        if (tile?.claimedBy) {
          const current = claimValues.get(tile.claimedBy) || { totalValue: 0, tileCount: 0, resourceTiles: 0, positions: [] };
          const tileValue = calculateTileValue(tile, resources);
          // Keep a bounded sample of land positions (enough for random teleport targets)
          if (current.positions.length < 200 && isStrangerWalkable(tile)) current.positions.push({ x, y });
          claimValues.set(tile.claimedBy, {
            totalValue: current.totalValue + tileValue,
            tileCount: current.tileCount + 1,
            resourceTiles: current.resourceTiles + (tile.resources.some(id => !tile.placedResources?.includes(id)) ? 1 : 0),
            positions: current.positions,
          });
        }
      }
    }
    
    // Build sovereignty info array
    const sovereigntyInfos: SovereigntyInfo[] = [];
    claimValues.forEach((value, claimerId) => {
      const memberInfo = memberSovereignties.get(claimerId);
      if (memberInfo?.sovereignty) {
        sovereigntyInfos.push({
          userId: claimerId,
          username: memberInfo.username,
          sovereignty: memberInfo.sovereignty,
          totalValue: value.totalValue,
          tileCount: value.tileCount,
          territoryPositions: value.positions,
          resourceTiles: value.resourceTiles,
        });
      }
    });
    
    return sovereigntyInfos.sort((a, b) => b.totalValue - a.totalValue);
  }, [memberSovereignties]);

  // Evaluate if stranger should pledge allegiance
  const evaluateAllegiance = useCallback((stranger: Stranger, sovereignties: SovereigntyInfo[], gameDay: number, limits: Map<string, number>, pledgedCounts: Map<string, number>): Stranger => {
    if ((stranger.taxExileUntilDay ?? 0) > gameDay) return stranger;
    // Only evaluate sometimes
    if (Math.random() > STRANGER_ALLEGIANCE_CHANCE) return stranger;
    
    if (sovereignties.length === 0) return stranger;
    
    // Find the most valuable sovereignty that meets threshold
    const topSovereignty = sovereignties.filter(s =>
      s.userId === stranger.allegiance?.userId || hasPledgeRoom(s.userId, limits, pledgedCounts)
    ).sort((a, b) => {
      const score = (s: SovereigntyInfo) => getCitizenTerritoryAttraction(s.totalValue, s.resourceTiles, s.tileCount);
      return score(b) - score(a);
    })[0];
    if (!topSovereignty) return stranger;
    if (topSovereignty.totalValue < ALLEGIANCE_VALUE_THRESHOLD || topSovereignty.tileCount < ALLEGIANCE_MIN_TILES) {
      // No sovereignty is valuable enough, possibly remove allegiance
      if (stranger.allegiance && Math.random() < 0.1) {
        return { ...stranger, allegiance: undefined };
      }
      return stranger;
    }
    
    // Already pledged to this sovereignty?
    if (stranger.allegiance?.userId === topSovereignty.userId) {
      return stranger;
    }
    
    // Weight by value - higher value = more likely to attract allegiance
    const abundance = topSovereignty.resourceTiles / Math.max(1, topSovereignty.tileCount);
    const attractionChance = Math.min(0.8, topSovereignty.totalValue / 1000) * (0.1 + 0.9 * abundance);
    if (Math.random() < attractionChance) {
      const newAllegiance: StrangerAllegiance = {
        userId: topSovereignty.userId,
        username: topSovereignty.username,
        sovereigntyName: topSovereignty.sovereignty.name,
        sovereigntyFlag: topSovereignty.sovereignty.flag,
        pledgedAt: Date.now(),
      };
      const home = topSovereignty.territoryPositions[0];
      return { ...stranger, allegiance: newAllegiance, ...(home ? { position: { ...home }, buildingKey: undefined } : {}) };
    }
    
    return stranger;
  }, []);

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
        return isStrangerWalkable(tile);
      });
  }, []);

  // Stranger gathers from any tile with resources (not just owned tiles)
  const strangerGatherFromTile = useCallback((stranger: Stranger, map: WorldMap, resources: Resource[]): {
    newStranger: Stranger;
    newTiles: WorldMap['tiles'];
  } | null => {
    // Find the current tile or nearby tiles with resources
    const { x, y } = stranger.position;
    const currentTile = map.tiles[y]?.[x];
    
    if (!currentTile || currentTile.resources.length === 0) return null;
    if (!canCitizenGatherHere(stranger, currentTile)) return null;
    
    // Filter out placed resources - strangers cannot gather them
    const foodId = getFreeFoodId(currentTile, new Map(resources.map(r => [r.id, r])));
    const gatherableResources = currentTile.resources.filter(
      resId => !currentTile.placedResources?.includes(resId)
    );
    
    if (!foodId && gatherableResources.length === 0) return null;
    
    const resourceToGather = foodId ?? gatherableResources[0];
    
    // Copy only the affected row instead of cloning the entire map
    const newTiles = [...map.tiles];
    const newRow = [...newTiles[y]];
    const gathered = gatherTileResource(currentTile, resourceToGather);
    // Food is shared stock: take one meal, not an entire tile's supply.
    if (foodId && gathered.quantity > 1) {
      const remaining = [...currentTile.resources];
      remaining.splice(remaining.indexOf(foodId), 1);
      gathered.tile = { ...currentTile, resources: remaining };
      gathered.quantity = 1;
    }
    newRow[x] = gathered.tile;
    newTiles[y] = newRow;
    
    // Add to inventory
    const newInventory = [...stranger.inventory];
    addToInventory(newInventory, resourceToGather, gathered.quantity);
    
    return {
      newStranger: { ...stranger, inventory: newInventory, coins: (stranger.coins ?? 0) + gathered.quantity * getCitizenGatherEarnings(resources.find(r => r.id === resourceToGather)?.coinValue ?? 0) },
      newTiles,
    };
  }, []);

  // Stranger moves to an adjacent tile (wanders around)
  const strangerMove = useCallback((stranger: Stranger, map: WorldMap, buildings: CitizenBuildingIndex, occupants: Map<string, number>, foods: Map<string, Resource>): Stranger => {
    if (stranger.health < MAX_HEALTH) {
      const foodStep = findCitizenFoodStep(stranger, map, foods, pos => moveCitizenIntoBuilding(stranger, pos, buildings, occupants) !== null);
      if (foodStep) return moveCitizenIntoBuilding(stranger, foodStep, buildings, occupants) ?? stranger;
    }
    let adjacentTiles = getAdjacentTiles(stranger.position.x, stranger.position.y, map);
    if (adjacentTiles.length === 0) return stranger;

    // Citizens at home sometimes head out; otherwise they stay in this turn.
    const exit = maybeExitBuilding(stranger, adjacentTiles, map, buildings, Math.random());
    if (exit) return exit;

    if (stranger.allegiance) {
      // Pledged strangers must stay inside their sovereignty's territory
      const currentTile = map.tiles[stranger.position.y]?.[stranger.position.x];
      const insideTerritory = currentTile?.claimedBy === stranger.allegiance.userId;
      const territoryTiles = adjacentTiles.filter(
        pos => map.tiles[pos.y][pos.x].claimedBy === stranger.allegiance?.userId
      );
      if (insideTerritory) {
        // Never step outside: move within territory or stay put
        if (territoryTiles.length === 0) return stranger;
        adjacentTiles = territoryTiles;
      } else if (territoryTiles.length > 0) {
        // Outside (e.g. just pledged): head back into the territory
        adjacentTiles = territoryTiles;
      } else {
        // No direct path home this step: only unclaimed tiles are allowed
        adjacentTiles = adjacentTiles.filter(pos => !map.tiles[pos.y][pos.x].claimedBy);
        if (adjacentTiles.length === 0) return stranger;
      }
    } else {
      // Unpledged strangers cannot enter claimed territory unless that
      // sovereignty has an open-borders policy.
      adjacentTiles = adjacentTiles.filter(pos => {
        const owner = map.tiles[pos.y][pos.x].claimedBy;
        if (!owner) return true;
        return memberSovereignties?.get(owner)?.sovereignty?.openBorders ?? false;
      });
      if (adjacentTiles.length === 0) return stranger;
    }
    
    // Strangers prefer tiles with resources since they gather
    const preferredTiles = adjacentTiles.filter(pos => {
      const tile = map.tiles[pos.y][pos.x];
      return tile.resources.length > 0;
    });
    
    adjacentTiles = adjacentTiles.filter(pos => moveCitizenIntoBuilding(stranger, pos, buildings, occupants) !== null);
    const availablePreferred = preferredTiles.filter(pos => adjacentTiles.some(p => p.x === pos.x && p.y === pos.y));
    // Outdoor citizens only head inside some of the time.
    const targetTiles = preferOutdoorTargets(availablePreferred.length > 0 ? availablePreferred : adjacentTiles, buildings, Math.random());
    if (!targetTiles.length) return stranger;
    const newPos = targetTiles[Math.floor(Math.random() * targetTiles.length)];
    
    return moveCitizenIntoBuilding(stranger, newPos, buildings, occupants) ?? stranger;
  }, [getAdjacentTiles, memberSovereignties]);

  // Update the stranger's happy index based on their conditions
  const updateHappiness = useCallback((stranger: Stranger, map: WorldMap, resources: Resource[]): Stranger => {
    let happiness = stranger.happiness ?? 50;
    const tile = map.tiles[stranger.position.y]?.[stranger.position.x];

    // Health drives mood strongly
    if (stranger.health >= 70) happiness += 2;
    else if (stranger.health < 30) happiness -= 3;
    else if (stranger.health < 50) happiness -= 1;

    // Belonging to a sovereignty and standing on its land feels safe
    if (stranger.allegiance) {
      happiness += tile?.claimedBy === stranger.allegiance.userId ? 2 : -1;
    }

    // Having food on hand
    const hasFood = stranger.inventory.some(slot => {
      if (!slot.resourceId || slot.quantity <= 0) return false;
      const res = resources.find(r => r.id === slot.resourceId);
      return !!res?.consumable;
    });
    if (hasFood) happiness += 1;
    else happiness -= 1;

    // Abundance nearby
    if (tile && tile.resources.length > 0) happiness += 1;

    // Companionship
    if (stranger.partnerId) happiness += 1;

    return { ...stranger, happiness: Math.max(0, Math.min(stranger.taxMoraleCeiling ?? 100, happiness)) };
  }, []);

  // Process one stranger's turn
  const processStrangerTurn = useCallback((stranger: Stranger, currentMap: WorldMap, resources: Resource[], sovereignties: SovereigntyInfo[], buildings: CitizenBuildingIndex, occupants: Map<string, number>, gameDay: number, limits: Map<string, number>, pledgedCounts: Map<string, number>): {
    stranger: Stranger;
    mapTiles?: WorldMap['tiles'];
  } => {
    let updatedStranger: Stranger = { ...stranger, lastActionTime: Date.now() };
    let newMapTiles: WorldMap['tiles'] | undefined;

    // Hard rule: pledged strangers must live inside their sovereignty's territory.
    // If the sovereignty no longer qualifies (too small / dissolved), the pledge lapses.
    if (updatedStranger.allegiance) {
      const own = sovereignties.find(s => s.userId === updatedStranger.allegiance?.userId);
      if ((!own || own.tileCount < ALLEGIANCE_MIN_TILES) && sovereignties.length > 0) {
        updatedStranger = { ...updatedStranger, allegiance: undefined };
      } else if (own) {
        const standing = currentMap.tiles[updatedStranger.position.y]?.[updatedStranger.position.x];
        const strandedOnWater = standing?.type === 'water';
        if ((standing?.claimedBy !== own.userId || strandedOnWater) && own.territoryPositions.length > 0) {
          const home = own.territoryPositions[Math.floor(Math.random() * own.territoryPositions.length)];
          updatedStranger = { ...updatedStranger, position: { ...home } };
        }
      }
    }

    
    // Priority 1: Consume if low health — only within own sovereign territory,
    // or anywhere unclaimed when unpledged
    const standingTile = currentMap.tiles[updatedStranger.position.y]?.[updatedStranger.position.x];
    const canConsumeHere = updatedStranger.allegiance
      ? standingTile?.claimedBy === updatedStranger.allegiance.userId
      : !standingTile?.claimedBy;

    const foods = new Map(resources.map(r => [r.id, r]));
    if (canConsumeHere && updatedStranger.health < MAX_HEALTH) {
      const consumed = consumeCitizenFood(updatedStranger, foods);
      if (consumed) {
        updatedStranger = updateHappiness(consumed, currentMap, resources);
        return { stranger: updatedStranger };
      }
    }

    
    // Priority 2: Gather from current tile (strangers don't claim, just gather)
    const foodHere = standingTile && canConsumeHere && getFreeFoodId(standingTile, foods);
    if (updatedStranger.health < MAX_HEALTH ? Boolean(foodHere) : Math.random() < STRANGER_GATHER_CHANCE) {
      const gatherResult = strangerGatherFromTile(updatedStranger, currentMap, resources);
      if (gatherResult) {
        updatedStranger = consumeCitizenFood(gatherResult.newStranger, foods) ?? gatherResult.newStranger;
        updatedStranger = updateHappiness(updatedStranger, currentMap, resources);
        newMapTiles = gatherResult.newTiles;
        return { stranger: updatedStranger, mapTiles: newMapTiles };
      }
    }
    
    // Priority 3: Move around (wander)
    if (updatedStranger.health < MAX_HEALTH || Math.random() < STRANGER_MOVE_CHANCE) {
      updatedStranger = strangerMove(updatedStranger, currentMap, buildings, occupants, foods);
    }
    
    // Priority 4: Evaluate allegiance to sovereignties
    updatedStranger = evaluateAllegiance(updatedStranger, sovereignties, gameDay, limits, pledgedCounts);

    // Finally: recompute the happy index
    updatedStranger = updateHappiness(updatedStranger, currentMap, resources);
    
    return { stranger: updatedStranger, mapTiles: newMapTiles };
  }, [strangerGatherFromTile, strangerMove, evaluateAllegiance, updateHappiness]);

  // Pair up happy pledged strangers and let couples have children
  const processRomance = useCallback((strangers: Stranger[], map: WorldMap, limits: Map<string, number>): Stranger[] => {
    const now = Date.now();
    const byId = new Map(strangers.map(s => [s.id, s]));
    const result = strangers.map(s => ({ ...s }));
    const indexById = new Map(result.map((s, i) => [s.id, i]));
    const isEligible = (s: Stranger) => !!s.allegiance && (s.happiness ?? 0) >= HAPPINESS_LOVE_THRESHOLD;

    // Break bonds that are no longer valid
    result.forEach(s => {
      if (!s.partnerId) return;
      const partner = byId.get(s.partnerId);
      if (!partner || !isEligible(s) || !partner.allegiance || partner.allegiance.userId !== s.allegiance?.userId) {
        s.partnerId = undefined;
      }
    });

    // Match singles that are standing next to each other under the same flag
    const singlesByTile = new Map<string, Stranger>();
    for (const s of result) {
      if (s.partnerId || !isEligible(s)) continue;
      const ownerId = s.allegiance?.userId;
      const key = `${ownerId}:${s.position.x},${s.position.y}`;
      const neighbourKeys = [
        key,
        `${ownerId}:${s.position.x + 1},${s.position.y}`,
        `${ownerId}:${s.position.x - 1},${s.position.y}`,
        `${ownerId}:${s.position.x},${s.position.y + 1}`,
        `${ownerId}:${s.position.x},${s.position.y - 1}`,
      ];
      let matched: Stranger | undefined;
      for (const nk of neighbourKeys) {
        const candidate = singlesByTile.get(nk);
        if (candidate && candidate.id !== s.id && !candidate.partnerId) {
          matched = candidate;
          singlesByTile.delete(nk);
          break;
        }
      }
      if (matched) {
        s.partnerId = matched.id;
        matched.partnerId = s.id;
      } else {
        singlesByTile.set(key, s);
      }
    }

    // Couples may have a child
    if (result.length >= MAX_POPULATION) return result;
    const babies: Stranger[] = [];
    const pledgedCounts = countPledgedCitizens(strangers);
    const handled = new Set<string>();
    for (const s of result) {
      if (!s.partnerId || handled.has(s.id)) continue;
      const pIndex = indexById.get(s.partnerId);
      const partner = pIndex !== undefined ? result[pIndex] : undefined;
      if (!partner || partner.partnerId !== s.id) continue;
      handled.add(s.id);
      handled.add(partner.id);
      if (!isEligible(s) || !isEligible(partner)) continue;
      if (now - (s.lastBirthTime ?? 0) < BIRTH_COOLDOWN_MS) continue;
      if (result.length + babies.length >= MAX_POPULATION) break;
      if (Math.random() > BIRTH_CHANCE) continue;

      // Born on the parents' land
      const tile = map.tiles[s.position.y]?.[s.position.x];
      if (!s.allegiance || !isStrangerWalkable(tile) || tile?.claimedBy !== s.allegiance.userId) continue;
      if (!hasPledgeRoom(s.allegiance.userId, limits, pledgedCounts)) continue;

      s.lastBirthTime = now;
      partner.lastBirthTime = now;
      babies.push({
        id: `stranger-born-${now}-${Math.floor(Math.random() * 100000)}`,
        name: generateCitizenName(s.name.split(' ').slice(-1)[0]),
        color: s.color,
        position: { ...s.position },
        inventory: Array.from({ length: 5 }, () => ({ resourceId: null, quantity: 0 })),
        health: 60,
        happiness: 60,
        allegiance: { ...s.allegiance },
      });
      pledgedCounts.set(s.allegiance.userId, (pledgedCounts.get(s.allegiance.userId) ?? 0) + 1);
    }

    return babies.length > 0 ? [...result, ...babies] : result;
  }, []);

  // Main stranger behavior loop
  useEffect(() => {
    if (!world.enableStrangers || !world.strangers || world.strangers.length === 0) return;
    
    const interval = setInterval(() => {
      // Skip simulation while the game is in a background tab.
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (now - lastUpdateRef.current < STRANGER_ACTION_INTERVAL) return;
      lastUpdateRef.current = now;
      
      setWorld(prev => {
        if (!prev.strangers || prev.strangers.length === 0) return prev;
        
        let currentMap = prev.map;
        const buildingCache = buildingCacheRef.current;
        const buildings = buildingCache?.tiles === prev.map.tiles && buildingCache.resources === prev.resources
          ? buildingCache.index : buildCitizenBuildingIndex(prev.map, prev.resources);
        buildingCacheRef.current = { tiles: prev.map.tiles, resources: prev.resources, index: buildings };
        const limits = getSovereigntyPopulationLimits(buildings);
        const gameHour = getWorldGameHour(prev.createdAt, now);
        const hungryCitizens = prev.strangers.map(s => applyCitizenHunger(s, gameHour));
        const citizens = reconcileCitizenBuildings(returnUnpledgedToUnclaimed(reconcilePledgePopulation(removeDeadCitizens(hungryCitizens), limits), currentMap), currentMap, buildings);
        const pledgedCounts = countPledgedCitizens(citizens);
        const gameDay = Math.max(0, Math.floor((now - new Date(prev.createdAt).getTime()) / 3600000));
        const occupants = countBuildingOccupants(citizens);
        const updatedStrangers: Stranger[] = [];
        let mapChanged = false;
        
        // Territory values are expensive to compute (full map scan) - cache them
        const cache = sovereigntyCacheRef.current;
        let sovereignties: SovereigntyInfo[];
        if (cache && now - cache.at < SOVEREIGNTY_CACHE_MS) {
          sovereignties = cache.data;
        } else {
          sovereignties = calculateSovereigntyValues(prev.map, prev.resources);
          sovereigntyCacheRef.current = { at: now, data: sovereignties };
        }
        
        // Process only a subset of strangers each tick to reduce performance impact
        const maxStrangersPerTick = Math.min(citizens.length, 50);
        const startIndex = Math.floor(Math.random() * Math.max(1, citizens.length - maxStrangersPerTick));
        
        for (let i = 0; i < citizens.length; i++) {
          const stranger = citizens[i];
          
          // Only process a subset each tick
          if (i >= startIndex && i < startIndex + maxStrangersPerTick) {
            const result = processStrangerTurn(stranger, currentMap, prev.resources, sovereignties, buildings, occupants, gameDay, limits, pledgedCounts);
            updatePledgeCounts(stranger, result.stranger, pledgedCounts);
            if (stranger.buildingKey) occupants.set(stranger.buildingKey, Math.max(0, (occupants.get(stranger.buildingKey) ?? 0) - 1));
            if (result.stranger.buildingKey) occupants.set(result.stranger.buildingKey, (occupants.get(result.stranger.buildingKey) ?? 0) + 1);
            updatedStrangers.push(result.stranger);
            
            if (result.mapTiles) {
              currentMap = { ...currentMap, tiles: result.mapTiles };
              mapChanged = true;
            }
          } else {
            updatedStrangers.push(stranger);
          }
        }
        
        // Schedule a save if map changed
        if (mapChanged) {
          // Throttle (not debounce): ticks every 3s would keep resetting a 5s debounce forever.
          latestStrangerMapRef.current = currentMap;
          if (!saveTimeoutRef.current) {
            saveTimeoutRef.current = setTimeout(() => {
              saveTimeoutRef.current = null;
              if (latestStrangerMapRef.current) void saveMapData(latestStrangerMapRef.current);
            }, 5000);
          }
        }
        
        // Gathering can remove a natural building during this tick.
        const finalBuildings = mapChanged ? buildCitizenBuildingIndex(currentMap, prev.resources) : buildings;
        const finalLimits = mapChanged ? getSovereigntyPopulationLimits(finalBuildings) : limits;
        const finalCitizens = removeDeadCitizens(returnUnpledgedToUnclaimed(reconcilePledgePopulation(updatedStrangers, finalLimits), currentMap));
        return {
          ...prev,
          strangers: reconcileCitizenBuildings(processRomance(finalCitizens, currentMap, finalLimits), currentMap, finalBuildings),
          map: currentMap,
        };
      });
    }, 1000); // Check every 1 second, but only act every STRANGER_ACTION_INTERVAL
    
    return () => {
      clearInterval(interval);
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
        saveTimeoutRef.current = null;
        if (latestStrangerMapRef.current) void saveMapData(latestStrangerMapRef.current);
      }
    };
  }, [world.enableStrangers, world.strangers?.length, processStrangerTurn, processRomance, calculateSovereigntyValues, setWorld, saveMapData]);

  return null;
};
