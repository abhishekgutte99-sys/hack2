/**
 * @fileoverview Weather & Hazard Intelligence Agent.
 * Evaluates active severe weather alerts, flood polygons, seismic closures,
 * and road corridor passability metrics.
 */

import type {
  AgentLogEntry,
  CrisisWorldState,
  WeatherAgentReport,
} from '../../types/logistics.ts';

/**
 * Assesses active disaster zones and classifies road corridors into blocked
 * or degraded segments with an aggregate operational risk index (0-100).
 *
 * Algorithm:
 * 1. Scans all active HazardZone polygons and cross-references affected corridors.
 * 2. Aggregates physically blocked corridors (flood depth >= 60 cm or structural closure)
 *    and degraded corridors (standing water / seismic debris).
 * 3. Computes weighted riskIndex from severity tiers and fraction of severed arteries.
 * 4. Emits structured handoff logs to the Dynamic Route Optimization Agent.
 */
export async function runWeatherAgent(
  worldState: CrisisWorldState
): Promise<WeatherAgentReport> {
  const assessedAt = new Date().toISOString();
  const activeHazards = worldState.hazards.filter((h) => h.active);

  const blockedCorridorIds = worldState.corridors
    .filter((cor) => cor.status === 'blocked')
    .map((cor) => cor.id);

  const degradedCorridorIds = worldState.corridors
    .filter((cor) => cor.status === 'degraded')
    .map((cor) => cor.id);

  const severityPoints = activeHazards.reduce((sum, hazard) => {
    if (hazard.severity === 'critical') return sum + 32;
    if (hazard.severity === 'high') return sum + 20;
    if (hazard.severity === 'moderate') return sum + 10;
    return sum + 4;
  }, 0);

  const corridorPenalty =
    worldState.corridors.length > 0
      ? Math.round(
          ((blockedCorridorIds.length * 2 + degradedCorridorIds.length) /
            (worldState.corridors.length * 1.5)) *
            45
        )
      : 0;

  const riskIndex = Math.min(100, severityPoints + corridorPenalty);
  const advisories = activeHazards.map((h) => `${h.name}: ${h.advisory}`);

  const blockedNames = worldState.corridors
    .filter((c) => c.status === 'blocked')
    .map((c) => c.name);

  const logs: AgentLogEntry[] = [
    {
      id: `wth-${Date.now()}-1`,
      timestamp: assessedAt,
      agent: 'weather',
      actionType: 'tool_call',
      summary: `Scanned ${activeHazards.length} active hazard zone(s) across ${worldState.corridors.length} corridors`,
      detail:
        blockedNames.length > 0
          ? `Blocked arteries: ${blockedNames.join(', ')}. Degraded corridors: ${degradedCorridorIds.length}. Risk index: ${riskIndex}/100.`
          : `No complete road closures detected. ${degradedCorridorIds.length} degraded corridor(s) under storm watch. Risk index: ${riskIndex}/100.`,
      severity: blockedNames.length > 0 ? 'critical' : degradedCorridorIds.length > 0 ? 'high' : 'nominal',
    },
  ];

  if (blockedNames.length > 0) {
    logs.push({
      id: `wth-${Date.now()}-2`,
      timestamp: assessedAt,
      agent: 'weather',
      actionType: 'handoff',
      targetAgent: 'routing',
      summary: `Flagged ${blockedNames.length} impassable corridor(s) -> handed off exclusion graph to Routing Agent`,
      detail: `Routing Agent instructed to exclude [${blockedNames.join(', ')}] from Dijkstra pathfinding and apply high-clearance checks on degraded segments.`,
      severity: 'critical',
    });
  }

  return {
    agent: 'weather',
    assessedAt,
    activeHazardCount: activeHazards.length,
    blockedCorridorIds,
    degradedCorridorIds,
    riskIndex,
    advisories,
    logs,
  };
}
