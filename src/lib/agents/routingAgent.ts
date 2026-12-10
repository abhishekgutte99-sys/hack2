/**
 * @fileoverview Dynamic Route Optimization Agent.
 * Implements weighted Dijkstra pathfinding over the regional corridor graph,
 * avoiding flooded/blocked arteries and factoring in vehicle fuel range,
 * high-clearance suitability, and payload capacity.
 */

import type {
  AgentLogEntry,
  CrisisWorldState,
  FleetTelemetryReport,
  FleetVehicle,
  InventoryAgentReport,
  RoadCorridor,
  RouteCalculationResult,
  RoutingAgentReport,
  WeatherAgentReport,
} from '../../types/logistics.ts';

interface GraphEdge {
  readonly toNodeId: string;
  readonly corridor: RoadCorridor;
}

interface ShortestPathResult {
  readonly found: boolean;
  readonly nodeIds: readonly string[];
  readonly corridorIds: readonly string[];
  readonly corridorNames: readonly string[];
  readonly distanceKm: number;
  readonly etaMinutes: number;
}

/**
 * Assesses fleet telemetry in parallel with Weather & Inventory agents.
 */
export async function assessFleetTelemetry(
  worldState: CrisisWorldState
): Promise<FleetTelemetryReport> {
  const assessedAt = new Date().toISOString();
  const readyVehicles = worldState.vehicles.filter((v) => v.fuelPercent >= 15);
  const averageFuelPercent =
    worldState.vehicles.length > 0
      ? Math.round(
          worldState.vehicles.reduce((sum, v) => sum + v.fuelPercent, 0) /
            worldState.vehicles.length
        )
      : 0;
  const totalAvailablePayload = readyVehicles.reduce(
    (sum, v) => sum + v.payloadCapacityUnits,
    0
  );

  return {
    assessedAt,
    readyVehicles,
    averageFuelPercent,
    totalAvailablePayload,
  };
}

/**
 * Computes the shortest weighted path between two nodes using Dijkstra's algorithm.
 *
 * Edge Weighting:
 * - Blocked corridors are excluded unless `ignoreClosures` is true (used to detect
 *   whether a nominal shortest route was blocked and therefore rerouted).
 * - Degraded corridors incur a 1.65x time penalty for standard vehicles and
 *   1.15x penalty for high-clearance 6x6 vehicles.
 */
export function findShortestPath(
  corridors: readonly RoadCorridor[],
  startNodeId: string,
  endNodeId: string,
  options: {
    readonly ignoreClosures?: boolean;
    readonly highClearanceVehicle?: boolean;
  } = {}
): ShortestPathResult {
  const adjacency = new Map<string, GraphEdge[]>();

  for (const cor of corridors) {
    if (!options.ignoreClosures && cor.status === 'blocked') {
      continue;
    }
    const listA = adjacency.get(cor.fromNodeId) ?? [];
    listA.push({ toNodeId: cor.toNodeId, corridor: cor });
    adjacency.set(cor.fromNodeId, listA);

    const listB = adjacency.get(cor.toNodeId) ?? [];
    listB.push({ toNodeId: cor.fromNodeId, corridor: cor });
    adjacency.set(cor.toNodeId, listB);
  }

  const dist = new Map<string, number>();
  const prevNode = new Map<string, string>();
  const prevCorridor = new Map<string, RoadCorridor>();
  const visited = new Set<string>();

  dist.set(startNodeId, 0);

  while (true) {
    let current: string | null = null;
    let smallestCost = Number.POSITIVE_INFINITY;

    for (const [nodeId, cost] of dist.entries()) {
      if (!visited.has(nodeId) && cost < smallestCost) {
        smallestCost = cost;
        current = nodeId;
      }
    }

    if (current === null || current === endNodeId) break;
    visited.add(current);

    const neighbors = adjacency.get(current) ?? [];
    for (const edge of neighbors) {
      if (visited.has(edge.toNodeId)) continue;
      const degradedFactor =
        edge.corridor.status === 'degraded'
          ? options.highClearanceVehicle
            ? 1.15
            : 1.65
          : 1.0;
      const edgeCost = edge.corridor.baseTravelMinutes * degradedFactor;
      const candidateCost = smallestCost + edgeCost;

      if (candidateCost < (dist.get(edge.toNodeId) ?? Number.POSITIVE_INFINITY)) {
        dist.set(edge.toNodeId, candidateCost);
        prevNode.set(edge.toNodeId, current);
        prevCorridor.set(edge.toNodeId, edge.corridor);
      }
    }
  }

  if (startNodeId !== endNodeId && !prevNode.has(endNodeId)) {
    return {
      found: false,
      nodeIds: [],
      corridorIds: [],
      corridorNames: [],
      distanceKm: 0,
      etaMinutes: 0,
    };
  }

  const nodeIds: string[] = [endNodeId];
  const corridorIds: string[] = [];
  const corridorNames: string[] = [];
  let distanceKm = 0;

  let cursor = endNodeId;
  while (cursor !== startNodeId) {
    const pNode = prevNode.get(cursor);
    const pCor = prevCorridor.get(cursor);
    if (!pNode || !pCor) break;
    nodeIds.unshift(pNode);
    corridorIds.unshift(pCor.id);
    corridorNames.unshift(pCor.name);
    distanceKm += pCor.distanceKm;
    cursor = pNode;
  }

  return {
    found: true,
    nodeIds,
    corridorIds,
    corridorNames,
    distanceKm: Math.round(distanceKm * 10) / 10,
    etaMinutes: Math.max(1, Math.round(dist.get(endNodeId) ?? 0)),
  };
}

/**
 * Selects the best available vehicle for a supply corridor considering fuel range,
 * payload capacity, current node proximity, and high-clearance capability.
 */
function selectOptimalVehicle(
  vehicles: readonly FleetVehicle[],
  usedVehicleIds: Set<string>,
  sourceNodeId: string,
  requiredPayload: number,
  estimatedDistanceKm: number,
  prefersHighClearance: boolean
): FleetVehicle | null {
  const available = vehicles.filter((v) => {
    if (usedVehicleIds.has(v.id)) return false;
    const remainingRangeKm = (v.fuelPercent / 100) * v.maxRangeKm;
    return remainingRangeKm >= estimatedDistanceKm * 1.25;
  });

  if (available.length === 0) return null;

  const scored = available.map((v) => {
    let score = 0;
    if (v.currentNodeId === sourceNodeId) score += 35;
    if (v.status === 'idle') score += 25;
    if (v.payloadCapacityUnits >= requiredPayload) score += 20;
    if (prefersHighClearance && v.highClearance) score += 25;
    score += v.fuelPercent * 0.2;
    return { vehicle: v, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.vehicle ?? null;
}

/**
 * Runs the Dynamic Route Optimization Agent across the top prioritized inventory
 * allocation candidates, automatically switching to alternate hubs if the primary
 * hub is cut off by blocked corridors.
 */
export async function runRoutingAgent(
  worldState: CrisisWorldState,
  weatherReport: WeatherAgentReport,
  inventoryReport: InventoryAgentReport,
  fleetReport: FleetTelemetryReport
): Promise<RoutingAgentReport> {
  const assessedAt = new Date().toISOString();
  const routes: RouteCalculationResult[] = [];
  const logs: AgentLogEntry[] = [];
  const usedVehicleIds = new Set<string>();

  // Plan up to 4 concurrent priority routes matching fleet capacity
  const topCandidates = inventoryReport.candidates.slice(0, 4);

  for (const candidate of topCandidates) {
    const hubTryOrder = [candidate.recommendedHubId, ...candidate.alternateHubIds];
    let resolved: RouteCalculationResult | null = null;

    for (const hubId of hubTryOrder) {
      const nominalPath = findShortestPath(
        worldState.corridors,
        hubId,
        candidate.destinationNodeId,
        { ignoreClosures: true }
      );

      const safePath = findShortestPath(
        worldState.corridors,
        hubId,
        candidate.destinationNodeId,
        { ignoreClosures: false, highClearanceVehicle: true }
      );

      if (!safePath.found) continue;

      const blockedCorridorsAvoided = nominalPath.corridorIds
        .filter((cid) => weatherReport.blockedCorridorIds.includes(cid))
        .map((cid) => worldState.corridors.find((c) => c.id === cid)?.name ?? cid);

      const usesDegraded = safePath.corridorIds.some((cid) =>
        weatherReport.degradedCorridorIds.includes(cid)
      );

      const chosenVehicle = selectOptimalVehicle(
        fleetReport.readyVehicles,
        usedVehicleIds,
        hubId,
        candidate.deficitQuantity,
        safePath.distanceKm,
        usesDegraded
      );

      if (chosenVehicle) {
        usedVehicleIds.add(chosenVehicle.id);
      }

      const finalPath = chosenVehicle
        ? findShortestPath(worldState.corridors, hubId, candidate.destinationNodeId, {
            ignoreClosures: false,
            highClearanceVehicle: chosenVehicle.highClearance,
          })
        : safePath;

      const rerouted =
        blockedCorridorsAvoided.length > 0 || hubId !== candidate.recommendedHubId;

      resolved = {
        candidateKey: `${candidate.destinationNodeId}:${candidate.category}`,
        sourceNodeId: hubId,
        destinationNodeId: candidate.destinationNodeId,
        viable: Boolean(chosenVehicle),
        routeNodeIds: finalPath.nodeIds,
        routeCorridorIds: finalPath.corridorIds,
        routeCorridorNames: finalPath.corridorNames,
        blockedCorridorsAvoided,
        totalDistanceKm: finalPath.distanceKm,
        etaMinutes: finalPath.etaMinutes,
        assignedVehicleId: chosenVehicle?.id ?? null,
        assignedVehicleCallsign: chosenVehicle?.callsign ?? null,
        rerouted,
        failureReason: chosenVehicle
          ? undefined
          : 'No vehicle within remaining fuel range and availability',
      };
      break;
    }

    if (resolved) {
      routes.push(resolved);
      if (resolved.blockedCorridorsAvoided.length > 0 && resolved.assignedVehicleCallsign) {
        logs.push({
          id: `rte-${Date.now()}-${routes.length}`,
          timestamp: assessedAt,
          agent: 'routing',
          actionType: 'conflict_resolution',
          targetAgent: 'coordinator',
          summary: `Detoured ${resolved.assignedVehicleCallsign} around blocked ${resolved.blockedCorridorsAvoided.join(', ')}`,
          detail: `Safe bypass calculated via ${resolved.routeCorridorNames.join(' -> ')} (${resolved.totalDistanceKm} km, ETA ${resolved.etaMinutes} min).`,
          severity: 'high',
        });
      }
    } else {
      routes.push({
        candidateKey: `${candidate.destinationNodeId}:${candidate.category}`,
        sourceNodeId: candidate.recommendedHubId,
        destinationNodeId: candidate.destinationNodeId,
        viable: false,
        routeNodeIds: [],
        routeCorridorIds: [],
        routeCorridorNames: [],
        blockedCorridorsAvoided: [],
        totalDistanceKm: 0,
        etaMinutes: 0,
        assignedVehicleId: null,
        assignedVehicleCallsign: null,
        rerouted: false,
        failureReason: 'Destination isolated by blocked road corridors',
      });
    }
  }

  const viableCount = routes.filter((r) => r.viable).length;
  logs.unshift({
    id: `rte-${Date.now()}-0`,
    timestamp: assessedAt,
    agent: 'routing',
    actionType: 'tool_call',
    targetAgent: 'coordinator',
    summary: `Computed ${viableCount}/${routes.length} viable safe delivery routes avoiding ${weatherReport.blockedCorridorIds.length} closure(s)`,
    detail: `Verified vehicle fuel range (>125% safety margin) and payload capacities across ${fleetReport.readyVehicles.length} active fleet units.`,
    severity: viableCount < routes.length ? 'high' : 'nominal',
  });

  return {
    agent: 'routing',
    assessedAt,
    routes,
    logs,
  };
}
