/**
 * @fileoverview Autonomous Dispatch & Order Coordinator Agent.
 * Executes Phase 1 independent agent assessments concurrently via Promise.all(),
 * runs Phase 2 route optimization, and synthesizes final dispatch manifests with
 * optional server-side Gemini reasoning enrichment and deterministic fallback.
 */

import type {
  AgentLogEntry,
  ControlMode,
  CrisisWorldState,
  DispatchManifest,
  EngineMode,
  InventoryAgentReport,
  OrchestrationResponsePayload,
  RoutingAgentReport,
  ScenarioTriggerType,
  WeatherAgentReport,
} from '../../types/logistics.ts';
import { SUPPLY_LABELS } from '../networkData.ts';
import { runInventoryAgent } from './inventoryAgent.ts';
import { assessFleetTelemetry, runRoutingAgent } from './routingAgent.ts';
import { runWeatherAgent } from './weatherAgent.ts';

export interface CoordinatorSynthesisResult {
  readonly coordinatorSummary: string;
  readonly dispatchRationales: Readonly<Record<string, string>>;
  readonly conflictResolutionNote?: string;
  readonly engineMode: EngineMode;
  readonly modelUsed: string;
  readonly fallbackReason?: string;
}

export type CoordinatorSynthesizerFn = (context: {
  readonly trigger: ScenarioTriggerType;
  readonly controlMode: ControlMode;
  readonly operatorDirective: string;
  readonly weatherReport: WeatherAgentReport;
  readonly inventoryReport: InventoryAgentReport;
  readonly routingReport: RoutingAgentReport;
  readonly draftDispatches: readonly DispatchManifest[];
}) => Promise<CoordinatorSynthesisResult>;

/**
 * Deterministic rule-based synthesis engine used when Gemini API is unavailable
 * or rate-limited, ensuring uninterrupted crisis response operations.
 */
export function buildDeterministicSynthesis(context: {
  readonly trigger: ScenarioTriggerType;
  readonly controlMode: ControlMode;
  readonly operatorDirective: string;
  readonly weatherReport: WeatherAgentReport;
  readonly inventoryReport: InventoryAgentReport;
  readonly routingReport: RoutingAgentReport;
  readonly draftDispatches: readonly DispatchManifest[];
  readonly fallbackReason?: string;
}): CoordinatorSynthesisResult {
  const { draftDispatches, weatherReport, controlMode, operatorDirective, fallbackReason } =
    context;

  const reroutedCount = draftDispatches.filter(
    (d) => d.blockedCorridorsAvoided.length > 0
  ).length;

  const dispatchRationales: Record<string, string> = {};
  for (const dispatch of draftDispatches) {
    const avoidClause =
      dispatch.blockedCorridorsAvoided.length > 0
        ? `Rerouted around blocked ${dispatch.blockedCorridorsAvoided.join(', ')} via ${dispatch.routeCorridorNames.join(' -> ')}.`
        : `Direct safe transit via ${dispatch.routeCorridorNames.join(' -> ')}.`;
    dispatchRationales[dispatch.id] =
      `Matched ${dispatch.quantity} ${SUPPLY_LABELS[dispatch.supplyCategory]} from ${dispatch.sourceName} to ${dispatch.destinationName} (${dispatch.priority.toUpperCase()} priority). ${avoidClause}`;
  }

  const modeClause =
    controlMode === 'autonomous'
      ? 'Autonomous dispatch orders executed immediately.'
      : 'Critical manifests queued for human operator approval before launch.';

  const directiveClause = operatorDirective
    ? ` Operator directive factored: "${operatorDirective}".`
    : '';

  const coordinatorSummary =
    draftDispatches.length > 0
      ? `Coordinated ${draftDispatches.length} relief dispatch(es) (${reroutedCount} hazard bypasses) across risk index ${weatherReport.riskIndex}/100. ${modeClause}${directiveClause}`
      : `No new dispatches required. Regional network monitored at risk index ${weatherReport.riskIndex}/100.`;

  return {
    coordinatorSummary,
    dispatchRationales,
    conflictResolutionNote:
      reroutedCount > 0
        ? `Coordinator resolved ${reroutedCount} corridor conflict(s) by pairing alternate open arteries with available depot reserves.`
        : undefined,
    engineMode: 'deterministic-fallback',
    modelUsed: 'deterministic-rules-v1',
    fallbackReason,
  };
}

/**
 * Runs the full two-phase multi-agent orchestration pipeline:
 *
 * Phase 1 (Parallel Execution via Promise.all):
 *   - Weather & Hazard Intelligence Agent
 *   - Inventory & Supplier Sourcing Agent
 *   - Fleet Telemetry Assessment
 *
 * Phase 2 (Routing & Coordinator Synthesis):
 *   - Dynamic Route Optimization Agent (weighted Dijkstra avoiding closed corridors)
 *   - Coordinator Agent synthesis (live Gemini API on server or deterministic fallback)
 *   - Final DispatchManifest generation respecting Autonomous vs. Human-in-the-Loop controls.
 */
export async function orchestrateMultiAgentResponse(params: {
  readonly trigger: ScenarioTriggerType;
  readonly controlMode: ControlMode;
  readonly operatorDirective: string;
  readonly worldState: CrisisWorldState;
  readonly synthesizer?: CoordinatorSynthesizerFn;
}): Promise<OrchestrationResponsePayload> {
  const startedAt = Date.now();
  const requestId = `orch-${startedAt}-${Math.random().toString(36).slice(2, 7)}`;

  // Phase 1: Concurrent assessment across independent sub-agents
  const parallelStart = Date.now();
  const [weatherReport, inventoryReport, fleetReport] = await Promise.all([
    runWeatherAgent(params.worldState),
    runInventoryAgent(params.worldState),
    assessFleetTelemetry(params.worldState),
  ]);
  const parallelPhaseMs = Math.max(1, Date.now() - parallelStart);

  // Phase 2: Route optimization conditioned on Phase 1 hazard & stock outputs
  const routingReport = await runRoutingAgent(
    params.worldState,
    weatherReport,
    inventoryReport,
    fleetReport
  );

  const now = new Date().toISOString();
  const nodeById = new Map(params.worldState.nodes.map((n) => [n.id, n]));

  const draftDispatches: DispatchManifest[] = [];
  for (let i = 0; i < routingReport.routes.length; i += 1) {
    const route = routingReport.routes[i];
    if (!route.viable || !route.assignedVehicleId || !route.assignedVehicleCallsign) {
      continue;
    }

    const candidate = inventoryReport.candidates.find(
      (c) => `${c.destinationNodeId}:${c.category}` === route.candidateKey
    );
    if (!candidate) continue;

    const sourceNode = nodeById.get(route.sourceNodeId);
    const destNode = nodeById.get(route.destinationNodeId);
    const vehicle = params.worldState.vehicles.find(
      (v) => v.id === route.assignedVehicleId
    );
    if (!sourceNode || !destNode || !vehicle) continue;

    const stockAtSource =
      sourceNode.inventory?.find((s) => s.category === candidate.category)?.quantity ??
      candidate.availableQuantity;

    const dispatchQuantity = Math.max(
      1,
      Math.min(
        candidate.deficitQuantity,
        stockAtSource,
        vehicle.payloadCapacityUnits
      )
    );

    const requiresApproval =
      params.controlMode === 'human_in_the_loop' &&
      (candidate.urgency === 'critical' ||
        candidate.urgency === 'high' ||
        route.rerouted);

    const initialStatus = requiresApproval
      ? 'pending_approval'
      : route.rerouted
      ? 'rerouted'
      : 'en_route';

    draftDispatches.push({
      id: `DSP-${String(startedAt).slice(-4)}-${i + 1}`,
      createdAt: now,
      status: initialStatus,
      priority: candidate.urgency,
      sourceNodeId: sourceNode.id,
      sourceName: sourceNode.name,
      destinationNodeId: destNode.id,
      destinationName: destNode.name,
      vehicleId: vehicle.id,
      vehicleCallsign: vehicle.callsign,
      supplyCategory: candidate.category,
      quantity: dispatchQuantity,
      routeNodeIds: route.routeNodeIds,
      routeCorridorNames: route.routeCorridorNames,
      blockedCorridorsAvoided: route.blockedCorridorsAvoided,
      distanceKm: route.totalDistanceKm,
      etaMinutes: route.etaMinutes,
      rationale: '',
      requiresApproval,
    });
  }

  // Synthesize coordinator reasoning (Gemini live if provided, else deterministic)
  const synthesis = params.synthesizer
    ? await params.synthesizer({
        trigger: params.trigger,
        controlMode: params.controlMode,
        operatorDirective: params.operatorDirective,
        weatherReport,
        inventoryReport,
        routingReport,
        draftDispatches,
      })
    : buildDeterministicSynthesis({
        trigger: params.trigger,
        controlMode: params.controlMode,
        operatorDirective: params.operatorDirective,
        weatherReport,
        inventoryReport,
        routingReport,
        draftDispatches,
        fallbackReason: 'Local deterministic synthesis requested',
      });

  const newDispatches: DispatchManifest[] = draftDispatches.map((d) => ({
    ...d,
    rationale:
      synthesis.dispatchRationales[d.id] ??
      `Dispatched ${d.quantity} units of ${SUPPLY_LABELS[d.supplyCategory]} from ${d.sourceName} to ${d.destinationName}.`,
  }));

  const coordinatorLogs: AgentLogEntry[] = [];

  if (synthesis.conflictResolutionNote) {
    coordinatorLogs.push({
      id: `crd-${Date.now()}-1`,
      timestamp: now,
      agent: 'coordinator',
      actionType: 'conflict_resolution',
      summary: synthesis.conflictResolutionNote,
      detail: synthesis.coordinatorSummary,
      severity: 'high',
    });
  }

  for (const dispatch of newDispatches) {
    coordinatorLogs.push({
      id: `crd-dsp-${dispatch.id}`,
      timestamp: now,
      agent: 'coordinator',
      actionType: 'dispatch',
      summary:
        dispatch.requiresApproval
          ? `Awaiting approval: ${dispatch.vehicleCallsign} (${dispatch.sourceName} -> ${dispatch.destinationName})`
          : `Dispatched ${dispatch.vehicleCallsign}: ${dispatch.quantity} ${SUPPLY_LABELS[dispatch.supplyCategory]} -> ${dispatch.destinationName}`,
      detail: `${dispatch.rationale} ETA ${dispatch.etaMinutes} min (${dispatch.distanceKm} km).`,
      severity: dispatch.priority,
    });
  }

  if (newDispatches.length === 0) {
    coordinatorLogs.push({
      id: `crd-${Date.now()}-empty`,
      timestamp: now,
      agent: 'coordinator',
      actionType: 'assessment',
      summary: 'Coordinator completed cycle with no unfulfilled dispatchable orders',
      detail: synthesis.coordinatorSummary,
      severity: 'nominal',
    });
  }

  const allLogs: AgentLogEntry[] = [
    ...weatherReport.logs,
    ...inventoryReport.logs,
    ...routingReport.logs,
    ...coordinatorLogs,
  ];

  const executionTimeMs = Math.max(1, Date.now() - startedAt);

  return {
    requestId,
    engineMode: synthesis.engineMode,
    modelUsed: synthesis.modelUsed,
    fallbackReason: synthesis.fallbackReason,
    executionTimeMs,
    parallelPhaseMs,
    weatherReport,
    inventoryReport,
    routingReport,
    newDispatches,
    coordinatorSummary: synthesis.coordinatorSummary,
    logs: allLogs,
  };
}
