/**
 * @fileoverview Inventory & Supplier Sourcing Agent.
 * Scans regional warehouses, evaluates expiry/priority flags, ranks unfulfilled
 * hospital/shelter deficits under scarcity, and recommends resilient supply hubs.
 */

import type {
  AgentLogEntry,
  CrisisWorldState,
  InventoryAgentReport,
  MapNode,
  PriorityLevel,
  StockAllocationCandidate,
  SupplyCategory,
} from '../../types/logistics.ts';
import { SUPPLY_LABELS } from '../networkData.ts';

const URGENCY_WEIGHT: Record<PriorityLevel, number> = {
  critical: 100,
  high: 65,
  moderate: 35,
  nominal: 15,
};

/**
 * Computes Euclidean distance between two map nodes for proximity tie-breaking
 * when multiple depots hold sufficient stock.
 */
function euclideanDistance(a: MapNode, b: MapNode): number {
  const dx = a.coordinates.x - b.coordinates.x;
  const dy = a.coordinates.y - b.coordinates.y;
  return Math.hypot(dx, dy);
}

/**
 * Computes a deterministic priority score for a supply deficit under scarcity.
 *
 * Scoring factors:
 * - Base urgency weight (critical=100, high=65, moderate=35, nominal=15)
 * - Active SOS multiplier (+45)
 * - Node class bonus (hospital=+30, shelter=+15)
 * - Life-critical supply bonus (medical_kits=+20, generators=+15, potable_water=+12)
 * - Affected population scaling (up to +20)
 */
export function calculateDeficitPriorityScore(
  node: MapNode,
  category: SupplyCategory,
  urgency: PriorityLevel
): number {
  let score = URGENCY_WEIGHT[urgency];
  if (node.sosActive) score += 45;
  if (node.type === 'hospital') score += 30;
  if (node.type === 'shelter') score += 15;

  if (category === 'medical_kits') score += 20;
  else if (category === 'generators') score += 15;
  else if (category === 'potable_water') score += 12;
  else score += 6;

  if (node.populationAffected) {
    score += Math.min(20, Math.round(node.populationAffected / 35));
  }
  return score;
}

/**
 * Scans all warehouses and demand nodes to produce a scarcity-sorted allocation
 * candidate queue with primary and backup supplier hubs.
 *
 * Algorithm:
 * 1. Identifies operational warehouses and flags any depleted hubs (zero critical stock).
 * 2. Extracts all unfulfilled deficits across hospitals and relief shelters.
 * 3. Sorts deficits descending by calculateDeficitPriorityScore() so life-safety
 *    hospital SOS needs always preempt routine replenishment under scarcity.
 * 4. Matches each deficit against warehouses with available stock, favoring
 *    soon-to-expire cold-chain stock (FEFO: First-Expired First-Out) and proximity.
 */
export async function runInventoryAgent(
  worldState: CrisisWorldState
): Promise<InventoryAgentReport> {
  const assessedAt = new Date().toISOString();
  const warehouses = worldState.nodes.filter((n) => n.type === 'warehouse');
  const demandNodes = worldState.nodes.filter(
    (n) => (n.type === 'hospital' || n.type === 'shelter') && (n.deficits?.length ?? 0) > 0
  );

  const depletedHubIds = warehouses
    .filter((hub) => {
      if (hub.operationalStatus === 'depleted') return true;
      const criticalEmpty = (hub.inventory ?? []).some(
        (item) =>
          (item.category === 'medical_kits' || item.category === 'potable_water') &&
          item.quantity === 0
      );
      return criticalEmpty;
    })
    .map((hub) => hub.id);

  // Track virtual remaining stock during candidate planning to handle scarcity accurately
  const virtualStock = new Map<string, number>();
  for (const hub of warehouses) {
    for (const item of hub.inventory ?? []) {
      virtualStock.set(`${hub.id}:${item.category}`, item.quantity);
    }
  }

  interface RawDeficitTask {
    node: MapNode;
    category: SupplyCategory;
    remainingNeeded: number;
    urgency: PriorityLevel;
    priorityScore: number;
  }

  const tasks: RawDeficitTask[] = [];
  for (const node of demandNodes) {
    for (const deficit of node.deficits ?? []) {
      const remainingNeeded = Math.max(0, deficit.requiredQuantity - deficit.fulfilledQuantity);
      if (remainingNeeded <= 0) continue;
      tasks.push({
        node,
        category: deficit.category,
        remainingNeeded,
        urgency: node.sosActive ? 'critical' : deficit.urgency,
        priorityScore: calculateDeficitPriorityScore(
          node,
          deficit.category,
          node.sosActive ? 'critical' : deficit.urgency
        ),
      });
    }
  }

  // Strict priority sorting under scarcity
  tasks.sort((a, b) => b.priorityScore - a.priorityScore);

  const candidates: StockAllocationCandidate[] = [];

  for (const task of tasks) {
    const eligibleHubs = warehouses
      .map((hub) => {
        const stockKey = `${hub.id}:${task.category}`;
        const available = virtualStock.get(stockKey) ?? 0;
        const stockMeta = (hub.inventory ?? []).find((i) => i.category === task.category);
        const distance = euclideanDistance(hub, task.node);
        // FEFO bonus: prioritize expiring medical stock within 48h while staying close
        const fefoBonus = stockMeta && stockMeta.expiryHours <= 48 ? -85 : 0;
        const score = distance + fefoBonus;
        return { hub, available, score };
      })
      .filter((entry) => entry.available > 0)
      .sort((a, b) => a.score - b.score);

    if (eligibleHubs.length === 0) continue;

    const primary = eligibleHubs[0];
    const allocated = Math.min(task.remainingNeeded, primary.available);
    virtualStock.set(`${primary.hub.id}:${task.category}`, primary.available - allocated);

    candidates.push({
      destinationNodeId: task.node.id,
      destinationName: task.node.name,
      category: task.category,
      deficitQuantity: task.remainingNeeded,
      urgency: task.urgency,
      priorityScore: task.priorityScore,
      recommendedHubId: primary.hub.id,
      recommendedHubName: primary.hub.name,
      availableQuantity: primary.available,
      alternateHubIds: eligibleHubs.slice(1).map((e) => e.hub.id),
    });
  }

  const totalCriticalDeficits = candidates.filter((c) => c.urgency === 'critical').length;
  const logs: AgentLogEntry[] = [
    {
      id: `inv-${Date.now()}-1`,
      timestamp: assessedAt,
      agent: 'inventory',
      actionType: 'tool_call',
      summary: `Audited ${warehouses.length} supply hubs; ranked ${candidates.length} active relief deficit(s)`,
      detail:
        candidates.length > 0
          ? `Top priority: ${candidates[0].destinationName} (${SUPPLY_LABELS[candidates[0].category]}, score ${candidates[0].priorityScore}) -> matched with ${candidates[0].recommendedHubName}.`
          : 'All regional hospital and shelter deficits are currently satisfied.',
      severity: totalCriticalDeficits > 0 ? 'critical' : candidates.length > 0 ? 'high' : 'nominal',
    },
  ];

  if (depletedHubIds.length > 0) {
    const depletedNames = warehouses
      .filter((w) => depletedHubIds.includes(w.id))
      .map((w) => w.name);
    logs.push({
      id: `inv-${Date.now()}-2`,
      timestamp: assessedAt,
      agent: 'inventory',
      actionType: 'conflict_resolution',
      targetAgent: 'coordinator',
      summary: `Detected depleted hub(s): ${depletedNames.join(', ')} -> re-sourcing from operational reserves`,
      detail: `Inventory Agent bypassed depleted stocks and prioritized alternate depots with FEFO cold-chain compliance.`,
      severity: 'critical',
    });
  }

  return {
    agent: 'inventory',
    assessedAt,
    totalCriticalDeficits,
    depletedHubIds,
    candidates,
    logs,
  };
}
