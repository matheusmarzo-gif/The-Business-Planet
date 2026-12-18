import type { CityAssembly } from './city.js';
import { getCityAtPosition, MUNICIPAL_AREA_RADIUS } from './city.js';
import { RESIDENCES } from './residence.js';
import type { ResidentialBuilding } from './residence.js';

export const MAX_ROAD_PATH_TILES = 600;
export const ROAD_TILE_BASE_COST = 100;
const ROAD_PRICE_TIER_SIZE = 100;
const MAX_ROAD_CHARGE = 999_999_999_999.99;

export function getNextRoadTileCost(ownedRoadCount: number): number | null {
  if (!Number.isSafeInteger(ownedRoadCount) || ownedRoadCount < 0) {
    throw new RangeError('A quantidade de estradas existentes é inválida.');
  }
  const tier = Math.floor(Math.max(ownedRoadCount - 1, 0) / ROAD_PRICE_TIER_SIZE);
  const cost = ROAD_TILE_BASE_COST * 2 ** tier;
  return cost <= MAX_ROAD_CHARGE ? cost : null;
}

export function getRoadConstructionCost(
  ownedRoadCount: number,
  newRoadCount: number,
): number | null {
  if (!Number.isSafeInteger(ownedRoadCount) || ownedRoadCount < 0) {
    throw new RangeError('A quantidade de estradas existentes é inválida.');
  }
  if (!Number.isSafeInteger(newRoadCount) || newRoadCount < 0) {
    throw new RangeError('A quantidade de novas estradas é inválida.');
  }
  let total = 0;
  for (let index = 0; index < newRoadCount; index += 1) {
    const tileCost = getNextRoadTileCost(ownedRoadCount + index);
    if (tileCost === null || total + tileCost > MAX_ROAD_CHARGE) return null;
    total += tileCost;
  }
  return total;
}

export interface RoadTile {
  x: number;
  y: number;
  cityId: string;
}

export interface RoadPosition {
  x: number;
  y: number;
}

export interface RoadTileRevisionChange extends RoadPosition {
  revision: number;
  operation: 'upsert' | 'remove';
}

export function createRoadTileDeltaSince(
  cityId: string,
  changes: readonly RoadTileRevisionChange[],
  sinceRevision: number,
  throughRevision: number,
): { upsert: RoadTile[]; removed: RoadPosition[] } {
  if (
    !Number.isSafeInteger(sinceRevision) ||
    sinceRevision < 0 ||
    !Number.isSafeInteger(throughRevision) ||
    throughRevision < sinceRevision
  ) {
    throw new RangeError('A revisão das estradas da cidade é inválida.');
  }

  const latestByPosition = new Map<string, RoadTileRevisionChange>();
  for (const change of changes) {
    if (
      !Number.isSafeInteger(change.revision) ||
      change.revision <= sinceRevision ||
      change.revision > throughRevision
    ) {
      continue;
    }
    const key = `${change.x},${change.y}`;
    const previous = latestByPosition.get(key);
    if (!previous || change.revision > previous.revision) {
      latestByPosition.set(key, change);
    }
  }

  const latest = [...latestByPosition.values()].sort(
    (first, second) => first.y - second.y || first.x - second.x,
  );
  return {
    upsert: latest
      .filter((change) => change.operation === 'upsert')
      .map(({ x, y }) => ({ x, y, cityId })),
    removed: latest
      .filter((change) => change.operation === 'remove')
      .map(({ x, y }) => ({ x, y })),
  };
}

export type RoadPlacementError =
  | 'outside_municipality'
  | 'water'
  | 'building_overlap'
  | 'not_connected_to_city'
  | 'path_too_long';

function getRoadsConnectedToAssemblies(
  cities: readonly Pick<CityAssembly, 'id' | 'centerX' | 'centerY'>[],
  roads: readonly RoadTile[],
): Map<string, Map<string, RoadTile>> {
  const roadsByCity = new Map<string, Map<string, RoadTile>>();
  for (const road of roads) {
    const key = `${road.x},${road.y}`;
    const cityRoads = roadsByCity.get(road.cityId) ?? new Map<string, RoadTile>();
    cityRoads.set(key, road);
    roadsByCity.set(road.cityId, cityRoads);
  }

  const connectedRoadsByCity = new Map<string, Map<string, RoadTile>>();
  for (const city of cities) {
    const cityRoads = roadsByCity.get(city.id);
    if (!cityRoads) continue;

    const connectedRoads = new Map<string, RoadTile>();
    const queue: RoadTile[] = [];
    for (let offset = -1; offset <= 1; offset += 1) {
      for (const position of [
        { x: city.centerX + offset, y: city.centerY - 2 },
        { x: city.centerX + offset, y: city.centerY + 2 },
        { x: city.centerX - 2, y: city.centerY + offset },
        { x: city.centerX + 2, y: city.centerY + offset },
      ]) {
        const road = cityRoads.get(`${position.x},${position.y}`);
        if (road) queue.push(road);
      }
    }

    for (let index = 0; index < queue.length; index += 1) {
      const current = queue[index];
      if (!current) continue;
      const currentKey = `${current.x},${current.y}`;
      if (connectedRoads.has(currentKey)) continue;
      connectedRoads.set(currentKey, current);
      for (const [x, y] of [
        [current.x, current.y - 1],
        [current.x + 1, current.y],
        [current.x, current.y + 1],
        [current.x - 1, current.y],
      ]) {
        const neighbor = cityRoads.get(`${x},${y}`);
        if (neighbor && !connectedRoads.has(`${neighbor.x},${neighbor.y}`)) {
          queue.push(neighbor);
        }
      }
    }
    connectedRoadsByCity.set(city.id, connectedRoads);
  }
  return connectedRoadsByCity;
}

export function hasRoadConnectedToAssembly(
  city: Pick<CityAssembly, 'id' | 'centerX' | 'centerY'>,
  roads: readonly RoadTile[],
): boolean {
  return (getRoadsConnectedToAssemblies([city], roads).get(city.id)?.size ?? 0) > 0;
}

export function getRoadConnectedBuildingIds(
  cities: readonly Pick<CityAssembly, 'id' | 'centerX' | 'centerY'>[],
  roads: readonly RoadTile[],
  buildings: readonly Pick<ResidentialBuilding, 'id' | 'type' | 'x' | 'y' | 'cityId'>[],
): Set<string> {
  const buildingsByAdjacentRoad = new Map<string, Map<string, string[]>>();
  for (const building of buildings) {
    const definition = RESIDENCES[building.type];
    const cityBuildings = buildingsByAdjacentRoad.get(building.cityId) ??
      new Map<string, string[]>();
    const addAdjacentRoad = (x: number, y: number) => {
      const key = `${x},${y}`;
      const buildingIds = cityBuildings.get(key) ?? [];
      buildingIds.push(building.id);
      cityBuildings.set(key, buildingIds);
    };
    for (let offset = 0; offset < definition.width; offset += 1) {
      addAdjacentRoad(building.x + offset, building.y - 1);
      addAdjacentRoad(building.x + offset, building.y + definition.height);
    }
    for (let offset = 0; offset < definition.height; offset += 1) {
      addAdjacentRoad(building.x - 1, building.y + offset);
      addAdjacentRoad(building.x + definition.width, building.y + offset);
    }
    buildingsByAdjacentRoad.set(building.cityId, cityBuildings);
  }

  const connectedBuildingIds = new Set<string>();
  const connectedRoadsByCity = getRoadsConnectedToAssemblies(cities, roads);
  for (const [cityId, connectedRoads] of connectedRoadsByCity) {
    const cityBuildings = buildingsByAdjacentRoad.get(cityId);
    if (!cityBuildings) continue;
    for (const [key] of connectedRoads) {
      for (const buildingId of cityBuildings.get(key) ?? []) {
        connectedBuildingIds.add(buildingId);
      }
    }
  }
  return connectedBuildingIds;
}

export function getRoadPlacementError(
  position: RoadPosition,
  cities: Pick<CityAssembly, 'id' | 'centerX' | 'centerY'>[],
  isLandAt: (x: number, y: number) => boolean,
  residentialBuildings: Pick<ResidentialBuilding, 'type' | 'x' | 'y'>[] = [],
): RoadPlacementError | null {
  if (
    !cities.some(
      (city) =>
        Math.abs(city.centerX - position.x) <= MUNICIPAL_AREA_RADIUS &&
        Math.abs(city.centerY - position.y) <= MUNICIPAL_AREA_RADIUS,
    )
  ) {
    return 'outside_municipality';
  }

  if (!isLandAt(position.x, position.y)) return 'water';

  if (
    cities.some(
      (city) =>
        Math.abs(city.centerX - position.x) < 2 &&
        Math.abs(city.centerY - position.y) < 2,
    )
  ) {
    return 'building_overlap';
  }

  if (
    residentialBuildings.some((building) => {
      const residence = RESIDENCES[building.type];
      return (
        position.x >= building.x &&
        position.x < building.x + residence.width &&
        position.y >= building.y &&
        position.y < building.y + residence.height
      );
    })
  ) {
    return 'building_overlap';
  }

  return null;
}

export function getRoadConnectivityError(
  path: readonly RoadPosition[],
  cities: Pick<CityAssembly, 'id' | 'centerX' | 'centerY'>[],
  existingRoads: readonly RoadTile[],
): 'not_connected_to_city' | null {
  const roadsByCity = new Map<string, Map<string, RoadTile>>();
  const roadsByPosition = new Map<string, RoadTile>();
  for (const road of existingRoads) {
    const key = `${road.x},${road.y}`;
    roadsByPosition.set(key, road);
    const cityRoads = roadsByCity.get(road.cityId) ?? new Map<string, RoadTile>();
    cityRoads.set(key, road);
    roadsByCity.set(road.cityId, cityRoads);
  }

  const newRoadsByCity = new Map<string, Set<string>>();
  for (const position of path) {
    const city = getCityAtPosition(cities, position);
    if (!city) continue;
    const key = `${position.x},${position.y}`;
    if (roadsByPosition.has(key)) continue;

    const road = { ...position, cityId: city.id };
    const cityRoads = roadsByCity.get(city.id) ?? new Map<string, RoadTile>();
    cityRoads.set(key, road);
    roadsByCity.set(city.id, cityRoads);
    roadsByPosition.set(key, road);
    const newRoads = newRoadsByCity.get(city.id) ?? new Set<string>();
    newRoads.add(key);
    newRoadsByCity.set(city.id, newRoads);
  }

  const validRoadsByCity = getRoadsConnectedToAssemblies(
    cities,
    [...roadsByCity.values()].flatMap((cityRoads) => [...cityRoads.values()]),
  );

  for (const [cityId, newRoadKeys] of newRoadsByCity) {
    const validRoads = validRoadsByCity.get(cityId);
    if ([...newRoadKeys].some((key) => !validRoads?.has(key))) {
      return 'not_connected_to_city';
    }
  }

  return null;
}

export function getRoadAssetIndex(
  position: RoadPosition,
  roads: Pick<RoadTile, 'x' | 'y'>[],
  roadKeys = new Set(roads.map((road) => `${road.x},${road.y}`)),
): number {
  const north = roadKeys.has(`${position.x},${position.y - 1}`);
  const east = roadKeys.has(`${position.x + 1},${position.y}`);
  const south = roadKeys.has(`${position.x},${position.y + 1}`);
  const west = roadKeys.has(`${position.x - 1},${position.y}`);
  const connections = [north, east, south, west].filter(Boolean).length;

  if (connections === 4) return 7;
  if (connections === 3) {
    if (!south) return 8;
    if (!north) return 9;
    if (!east) return 10;
    return 11;
  }
  if (connections === 0 || connections === 2 && east && west) return 1;
  if (connections === 2 && north && south || connections === 1 && (north || south)) return 2;
  if (connections === 2 && north && east) return 5;
  if (connections === 2 && east && south) return 4;
  if (connections === 2 && south && west) return 3;
  if (connections === 2 && west && north) return 6;
  if (east || west) return 1;
  return 2;
}

export function getOrthogonalPath(
  from: RoadPosition,
  to: RoadPosition,
): RoadPosition[] {
  const path: RoadPosition[] = [];
  let x = from.x;
  let y = from.y;
  const dx = Math.abs(to.x - from.x);
  const dy = Math.abs(to.y - from.y);
  const stepX = Math.sign(to.x - from.x);
  const stepY = Math.sign(to.y - from.y);
  let progressX = 0;
  let progressY = 0;

  while (x !== to.x || y !== to.y) {
    if (y === to.y) {
      x += stepX;
      progressX += 1;
    } else if (x === to.x) {
      y += stepY;
      progressY += 1;
    } else if ((progressX + 0.5) / dx <= (progressY + 0.5) / dy) {
      x += stepX;
      progressX += 1;
    } else {
      y += stepY;
      progressY += 1;
    }
    path.push({ x, y });
  }

  return path;
}
