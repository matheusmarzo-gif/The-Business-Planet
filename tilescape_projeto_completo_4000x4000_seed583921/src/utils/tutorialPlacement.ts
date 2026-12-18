import {
  ASSEMBLY_SIZE,
  isFootprintInCityZone,
  MUNICIPAL_AREA_RADIUS,
  type CityAssembly,
} from '../types/city.js';
import {
  getResidencePlacementError,
  RESIDENCES,
  type ResidentialBuilding,
  type ResidenceType,
} from '../types/residence.js';
import type { RoadPosition } from '../types/road.js';

type TutorialBuildingPosition = Pick<ResidentialBuilding, 'type' | 'x' | 'y'>;

function getPositionKey(x: number, y: number): string {
  return `${x},${y}`;
}

export function findTutorialPlacementPosition(
  type: ResidenceType,
  city: CityAssembly,
  cities: CityAssembly[],
  buildings: TutorialBuildingPosition[],
  roads: RoadPosition[],
  isLandAt: (x: number, y: number) => boolean,
  map: { width: number; height: number },
  anchor: { x: number; y: number },
): RoadPosition | null {
  const definition = RESIDENCES[type];
  const originX = Math.round(anchor.x - definition.width / 2);
  const originY = Math.round(anchor.y - definition.height / 2);
  const minX = Math.max(0, city.centerX - MUNICIPAL_AREA_RADIUS);
  const minY = Math.max(0, city.centerY - MUNICIPAL_AREA_RADIUS);
  const maxX = Math.min(
    map.width - definition.width,
    city.centerX + MUNICIPAL_AREA_RADIUS - definition.width + 1,
  );
  const maxY = Math.min(
    map.height - definition.height,
    city.centerY + MUNICIPAL_AREA_RADIUS - definition.height + 1,
  );
  const maxDistance = MUNICIPAL_AREA_RADIUS * 2 + Math.max(definition.width, definition.height);
  const roadKeys = new Set(roads.map((road) => getPositionKey(road.x, road.y)));
  const blockedKeys = new Set<string>();

  for (const building of buildings) {
    const existing = RESIDENCES[building.type];
    for (let y = building.y; y < building.y + existing.height; y += 1) {
      for (let x = building.x; x < building.x + existing.width; x += 1) {
        blockedKeys.add(getPositionKey(x, y));
      }
    }
  }
  const assemblyOffset = Math.floor(ASSEMBLY_SIZE / 2);
  for (const existingCity of cities) {
    for (
      let y = existingCity.centerY - assemblyOffset;
      y <= existingCity.centerY + assemblyOffset;
      y += 1
    ) {
      for (
        let x = existingCity.centerX - assemblyOffset;
        x <= existingCity.centerX + assemblyOffset;
        x += 1
      ) {
        blockedKeys.add(getPositionKey(x, y));
      }
    }
  }

  for (let distance = 0; distance <= maxDistance; distance += 1) {
    for (let offsetY = -distance; offsetY <= distance; offsetY += 1) {
      const offsetX = distance - Math.abs(offsetY);
      const horizontalOffsets = offsetX === 0 ? [0] : [offsetX, -offsetX];
      for (const horizontalOffset of horizontalOffsets) {
        const x = originX + horizontalOffset;
        const y = originY + offsetY;
        const maxFootprintX = x + definition.width - 1;
        const maxFootprintY = y + definition.height - 1;
        if (
          x < minX ||
          y < minY ||
          maxFootprintX > maxX + definition.width - 1 ||
          maxFootprintY > maxY + definition.height - 1
        ) {
          continue;
        }

        const footprint = {
          minX: x,
          minY: y,
          maxX: maxFootprintX,
          maxY: maxFootprintY,
        };
        if (!isFootprintInCityZone([footprint], city.zones, definition.requiredZone)) continue;

        let hasAdjacentRoad = false;
        let isBlocked = false;
        let isOnLand = true;
        for (let tileY = y; tileY <= maxFootprintY && !isBlocked; tileY += 1) {
          for (let tileX = x; tileX <= maxFootprintX; tileX += 1) {
            const key = getPositionKey(tileX, tileY);
            if (blockedKeys.has(key) || roadKeys.has(key)) {
              isBlocked = true;
              break;
            }
            if (!isLandAt(tileX, tileY)) {
              isOnLand = false;
              break;
            }
            if (
              roadKeys.has(getPositionKey(tileX - 1, tileY)) ||
              roadKeys.has(getPositionKey(tileX + 1, tileY)) ||
              roadKeys.has(getPositionKey(tileX, tileY - 1)) ||
              roadKeys.has(getPositionKey(tileX, tileY + 1))
            ) {
              hasAdjacentRoad = true;
            }
          }
        }
        if (isBlocked || !isOnLand || (definition.requiresRoad && !hasAdjacentRoad)) continue;

        if (
          getResidencePlacementError(
            type,
            { x, y },
            cities,
            buildings,
            roads,
            isLandAt,
            map,
          ) === null
        ) {
          return { x, y };
        }
      }
    }
  }

  return null;
}
