/**
 * @fileoverview Shared Zod schemas for strict request validation, boundary
 * enforcement, and prompt-injection sanitization across client and server.
 */

import { z } from 'zod';

/**
 * Pattern detecting common prompt injection control sequences or raw script tags.
 */
const UNSAFE_DIRECTIVE_PATTERN =
  /(<\s*script|javascript:|ignore\s+previous\s+instructions|system\s*prompt|<\/?system>|\{\{|\}\}|[\u0000-\u0008\u000B\u000C\u000E-\u001F])/i;

export const SafeTextSchema = z
  .string()
  .trim()
  .min(1, 'Field cannot be empty')
  .max(240, 'Text exceeds maximum allowed length (240 chars)')
  .refine(
    (val) => !UNSAFE_DIRECTIVE_PATTERN.test(val),
    'Input contains disallowed control tokens or unsafe markup'
  );

export const OperatorDirectiveSchema = z
  .string()
  .trim()
  .max(280, 'Operator directive must be 280 characters or fewer')
  .refine(
    (val) => val.length === 0 || !UNSAFE_DIRECTIVE_PATTERN.test(val),
    'Directive rejected by prompt-injection and markup sanitizer'
  )
  .optional();

export const GeoPointSchema = z.object({
  x: z.number().finite().min(0).max(1000),
  y: z.number().finite().min(0).max(620),
});

export const SupplyCategorySchema = z.enum([
  'medical_kits',
  'potable_water',
  'food_rations',
  'generators',
]);

export const PriorityLevelSchema = z.enum(['critical', 'high', 'moderate', 'nominal']);

export const CorridorStatusSchema = z.enum(['open', 'degraded', 'blocked']);

export const HazardTypeSchema = z.enum([
  'flash_flood',
  'earthquake_damage',
  'storm_surge',
  'landslide',
]);

export const NodeTypeSchema = z.enum(['warehouse', 'hospital', 'shelter', 'junction']);

export const VehicleStatusSchema = z.enum([
  'idle',
  'en_route',
  'rerouting',
  'delivering',
  'awaiting_approval',
]);

export const DispatchStatusSchema = z.enum([
  'pending_approval',
  'approved',
  'en_route',
  'rerouted',
  'delivered',
  'overridden',
]);

export const ControlModeSchema = z.enum(['autonomous', 'human_in_the_loop']);

export const ScenarioTriggerSchema = z.enum([
  'flash_flood_hwy44',
  'warehouse_stockout',
  'critical_hospital_sos',
  'bridge_collapse',
  'custom_directive',
  'routine_sync',
]);

export const SupplyStockItemSchema = z.object({
  category: SupplyCategorySchema,
  label: SafeTextSchema,
  quantity: z.number().int().min(0).max(100000),
  unit: z.string().trim().min(1).max(32),
  expiryHours: z.number().int().min(1).max(8760),
  priorityFlag: PriorityLevelSchema,
});

export const SupplyDeficitSchema = z.object({
  category: SupplyCategorySchema,
  requiredQuantity: z.number().int().min(0).max(50000),
  fulfilledQuantity: z.number().int().min(0).max(50000),
  urgency: PriorityLevelSchema,
});

export const MapNodeSchema = z.object({
  id: z.string().regex(/^[a-z0-9_-]{2,40}$/),
  name: SafeTextSchema,
  code: z.string().trim().min(2).max(16),
  type: NodeTypeSchema,
  coordinates: GeoPointSchema,
  elevationMeters: z.number().min(-50).max(5000),
  populationAffected: z.number().int().min(0).max(500000).optional(),
  operationalStatus: z.enum(['operational', 'strained', 'critical', 'depleted']),
  inventory: z.array(SupplyStockItemSchema).max(12).optional(),
  deficits: z.array(SupplyDeficitSchema).max(12).optional(),
  sosActive: z.boolean().optional(),
  sosMessage: z.string().trim().max(240).optional(),
});

export const RoadCorridorSchema = z.object({
  id: z.string().regex(/^[a-z0-9_-]{2,40}$/),
  name: SafeTextSchema,
  fromNodeId: z.string().regex(/^[a-z0-9_-]{2,40}$/),
  toNodeId: z.string().regex(/^[a-z0-9_-]{2,40}$/),
  distanceKm: z.number().positive().max(500),
  baseTravelMinutes: z.number().positive().max(600),
  status: CorridorStatusSchema,
  hazardId: z.string().regex(/^[a-z0-9_-]{2,40}$/).optional(),
  floodDepthCm: z.number().min(0).max(1000).optional(),
});

export const HazardZoneSchema = z.object({
  id: z.string().regex(/^[a-z0-9_-]{2,40}$/),
  name: SafeTextSchema,
  type: HazardTypeSchema,
  severity: PriorityLevelSchema,
  polygon: z.array(GeoPointSchema).min(3).max(20),
  center: GeoPointSchema,
  affectedCorridorIds: z.array(z.string().regex(/^[a-z0-9_-]{2,40}$/)).max(20),
  advisory: SafeTextSchema,
  active: z.boolean(),
  timestamp: z.string().min(4).max(64),
});

export const FleetVehicleSchema = z.object({
  id: z.string().regex(/^[a-zA-Z0-9_-]{2,32}$/),
  callsign: z.string().trim().min(2).max(24),
  vehicleType: z.enum(['heavy_truck', 'medical_carrier', 'utility_van', 'high_clearance_6x6']),
  currentNodeId: z.string().regex(/^[a-z0-9_-]{2,40}$/),
  position: GeoPointSchema,
  fuelPercent: z.number().min(0).max(100),
  maxRangeKm: z.number().positive().max(2000),
  payloadCapacityUnits: z.number().int().positive().max(20000),
  highClearance: z.boolean(),
  status: VehicleStatusSchema,
  activeDispatchId: z.string().max(64).optional(),
  activeRouteNodeIds: z.array(z.string().regex(/^[a-z0-9_-]{2,40}$/)).max(20),
  routeProgress: z.number().min(0).max(1),
});

export const DispatchManifestSchema = z.object({
  id: z.string().trim().min(2).max(64),
  createdAt: z.string().min(4).max(64),
  status: DispatchStatusSchema,
  priority: PriorityLevelSchema,
  sourceNodeId: z.string().regex(/^[a-z0-9_-]{2,40}$/),
  sourceName: SafeTextSchema,
  destinationNodeId: z.string().regex(/^[a-z0-9_-]{2,40}$/),
  destinationName: SafeTextSchema,
  vehicleId: z.string().regex(/^[a-zA-Z0-9_-]{2,32}$/),
  vehicleCallsign: z.string().trim().min(2).max(24),
  supplyCategory: SupplyCategorySchema,
  quantity: z.number().int().positive().max(20000),
  routeNodeIds: z.array(z.string().regex(/^[a-z0-9_-]{2,40}$/)).min(2).max(20),
  routeCorridorNames: z.array(SafeTextSchema).max(20),
  blockedCorridorsAvoided: z.array(SafeTextSchema).max(20),
  distanceKm: z.number().min(0).max(2000),
  etaMinutes: z.number().min(0).max(1440),
  rationale: z.string().trim().min(1).max(600),
  requiresApproval: z.boolean(),
});

export const CrisisWorldStateSchema = z.object({
  nodes: z.array(MapNodeSchema).min(2).max(40),
  corridors: z.array(RoadCorridorSchema).min(1).max(80),
  hazards: z.array(HazardZoneSchema).max(20),
  vehicles: z.array(FleetVehicleSchema).min(1).max(30),
  dispatches: z.array(DispatchManifestSchema).max(50),
});

export const OrchestrationRequestSchema = z.object({
  trigger: ScenarioTriggerSchema,
  controlMode: ControlModeSchema,
  operatorDirective: OperatorDirectiveSchema,
  worldState: CrisisWorldStateSchema,
});

export type ValidatedOrchestrationRequest = z.infer<typeof OrchestrationRequestSchema>;

/**
 * Sanitizes plain operator text before injecting into any structured AI prompt.
 */
export function sanitizeOperatorDirective(input: string | undefined): string {
  if (!input) return '';
  return input
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[<>`]/g, '')
    .trim()
    .slice(0, 280);
}
