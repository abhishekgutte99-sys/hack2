/**
 * @fileoverview Strict TypeScript domain models for AegisRelief multi-agent
 * emergency response and supply chain coordination.
 */

export type AgentRole =
  | 'weather'
  | 'inventory'
  | 'routing'
  | 'coordinator';

export type NodeType = 'warehouse' | 'hospital' | 'shelter' | 'junction';

export type SupplyCategory =
  | 'medical_kits'
  | 'potable_water'
  | 'food_rations'
  | 'generators';

export type PriorityLevel = 'critical' | 'high' | 'moderate' | 'nominal';

export type CorridorStatus = 'open' | 'degraded' | 'blocked';

export type HazardType = 'flash_flood' | 'earthquake_damage' | 'storm_surge' | 'landslide';

export type VehicleStatus = 'idle' | 'en_route' | 'rerouting' | 'delivering' | 'awaiting_approval';

export type DispatchStatus =
  | 'pending_approval'
  | 'approved'
  | 'en_route'
  | 'rerouted'
  | 'delivered'
  | 'overridden';

export type ControlMode = 'autonomous' | 'human_in_the_loop';

export type EngineMode = 'gemini-live' | 'deterministic-fallback';

export type ScenarioTriggerType =
  | 'flash_flood_hwy44'
  | 'warehouse_stockout'
  | 'critical_hospital_sos'
  | 'bridge_collapse'
  | 'custom_directive'
  | 'routine_sync';

export interface GeoPoint {
  readonly x: number;
  readonly y: number;
}

export interface SupplyStockItem {
  readonly category: SupplyCategory;
  readonly label: string;
  readonly quantity: number;
  readonly unit: string;
  readonly expiryHours: number;
  readonly priorityFlag: PriorityLevel;
}

export interface SupplyDeficit {
  readonly category: SupplyCategory;
  readonly requiredQuantity: number;
  readonly fulfilledQuantity: number;
  readonly urgency: PriorityLevel;
}

export interface MapNode {
  readonly id: string;
  readonly name: string;
  readonly code: string;
  readonly type: NodeType;
  readonly coordinates: GeoPoint;
  readonly elevationMeters: number;
  readonly populationAffected?: number;
  readonly operationalStatus: 'operational' | 'strained' | 'critical' | 'depleted';
  readonly inventory?: readonly SupplyStockItem[];
  readonly deficits?: readonly SupplyDeficit[];
  readonly sosActive?: boolean;
  readonly sosMessage?: string;
}

export interface RoadCorridor {
  readonly id: string;
  readonly name: string;
  readonly fromNodeId: string;
  readonly toNodeId: string;
  readonly distanceKm: number;
  readonly baseTravelMinutes: number;
  readonly status: CorridorStatus;
  readonly hazardId?: string;
  readonly floodDepthCm?: number;
}

export interface HazardZone {
  readonly id: string;
  readonly name: string;
  readonly type: HazardType;
  readonly severity: PriorityLevel;
  readonly polygon: readonly GeoPoint[];
  readonly center: GeoPoint;
  readonly affectedCorridorIds: readonly string[];
  readonly advisory: string;
  readonly active: boolean;
  readonly timestamp: string;
}

export interface FleetVehicle {
  readonly id: string;
  readonly callsign: string;
  readonly vehicleType: 'heavy_truck' | 'medical_carrier' | 'utility_van' | 'high_clearance_6x6';
  readonly currentNodeId: string;
  readonly position: GeoPoint;
  readonly fuelPercent: number;
  readonly maxRangeKm: number;
  readonly payloadCapacityUnits: number;
  readonly highClearance: boolean;
  readonly status: VehicleStatus;
  readonly activeDispatchId?: string;
  readonly activeRouteNodeIds: readonly string[];
  readonly routeProgress: number;
}

export interface DispatchManifest {
  readonly id: string;
  readonly createdAt: string;
  readonly status: DispatchStatus;
  readonly priority: PriorityLevel;
  readonly sourceNodeId: string;
  readonly sourceName: string;
  readonly destinationNodeId: string;
  readonly destinationName: string;
  readonly vehicleId: string;
  readonly vehicleCallsign: string;
  readonly supplyCategory: SupplyCategory;
  readonly quantity: number;
  readonly routeNodeIds: readonly string[];
  readonly routeCorridorNames: readonly string[];
  readonly blockedCorridorsAvoided: readonly string[];
  readonly distanceKm: number;
  readonly etaMinutes: number;
  readonly rationale: string;
  readonly requiresApproval: boolean;
}

export interface AgentLogEntry {
  readonly id: string;
  readonly timestamp: string;
  readonly agent: AgentRole;
  readonly actionType: 'assessment' | 'tool_call' | 'handoff' | 'conflict_resolution' | 'dispatch' | 'operator_override';
  readonly targetAgent?: AgentRole;
  readonly summary: string;
  readonly detail: string;
  readonly severity: PriorityLevel;
}

export interface WeatherAgentReport {
  readonly agent: 'weather';
  readonly assessedAt: string;
  readonly activeHazardCount: number;
  readonly blockedCorridorIds: readonly string[];
  readonly degradedCorridorIds: readonly string[];
  readonly riskIndex: number;
  readonly advisories: readonly string[];
  readonly logs: readonly AgentLogEntry[];
}

export interface StockAllocationCandidate {
  readonly destinationNodeId: string;
  readonly destinationName: string;
  readonly category: SupplyCategory;
  readonly deficitQuantity: number;
  readonly urgency: PriorityLevel;
  readonly priorityScore: number;
  readonly recommendedHubId: string;
  readonly recommendedHubName: string;
  readonly availableQuantity: number;
  readonly alternateHubIds: readonly string[];
}

export interface InventoryAgentReport {
  readonly agent: 'inventory';
  readonly assessedAt: string;
  readonly totalCriticalDeficits: number;
  readonly depletedHubIds: readonly string[];
  readonly candidates: readonly StockAllocationCandidate[];
  readonly logs: readonly AgentLogEntry[];
}

export interface FleetTelemetryReport {
  readonly assessedAt: string;
  readonly readyVehicles: readonly FleetVehicle[];
  readonly averageFuelPercent: number;
  readonly totalAvailablePayload: number;
}

export interface RouteCalculationResult {
  readonly candidateKey: string;
  readonly sourceNodeId: string;
  readonly destinationNodeId: string;
  readonly viable: boolean;
  readonly routeNodeIds: readonly string[];
  readonly routeCorridorIds: readonly string[];
  readonly routeCorridorNames: readonly string[];
  readonly blockedCorridorsAvoided: readonly string[];
  readonly totalDistanceKm: number;
  readonly etaMinutes: number;
  readonly assignedVehicleId: string | null;
  readonly assignedVehicleCallsign: string | null;
  readonly rerouted: boolean;
  readonly failureReason?: string;
}

export interface RoutingAgentReport {
  readonly agent: 'routing';
  readonly assessedAt: string;
  readonly routes: readonly RouteCalculationResult[];
  readonly logs: readonly AgentLogEntry[];
}

export interface CrisisWorldState {
  readonly nodes: readonly MapNode[];
  readonly corridors: readonly RoadCorridor[];
  readonly hazards: readonly HazardZone[];
  readonly vehicles: readonly FleetVehicle[];
  readonly dispatches: readonly DispatchManifest[];
}

export interface OrchestrationRequestPayload {
  readonly trigger: ScenarioTriggerType;
  readonly controlMode: ControlMode;
  readonly operatorDirective?: string;
  readonly worldState: CrisisWorldState;
}

export interface OrchestrationResponsePayload {
  readonly requestId: string;
  readonly engineMode: EngineMode;
  readonly modelUsed: string;
  readonly fallbackReason?: string;
  readonly executionTimeMs: number;
  readonly parallelPhaseMs: number;
  readonly weatherReport: WeatherAgentReport;
  readonly inventoryReport: InventoryAgentReport;
  readonly routingReport: RoutingAgentReport;
  readonly newDispatches: readonly DispatchManifest[];
  readonly coordinatorSummary: string;
  readonly logs: readonly AgentLogEntry[];
}

export interface DiagnosticCheckResult {
  readonly id: string;
  readonly category: 'agent_logic' | 'security' | 'accessibility' | 'api_health';
  readonly name: string;
  readonly passed: boolean;
  readonly durationMs: number;
  readonly details: string;
  readonly metricLabel: string;
}
