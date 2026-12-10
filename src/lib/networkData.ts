/**
 * @fileoverview Baseline geospatial topology, regional supply depots, relief
 * shelters, hospitals, fleet units, and chaos scenario mutators for the
 * Cascadia Basin Emergency Relief Grid.
 */

import type {
  AgentLogEntry,
  CrisisWorldState,
  FleetVehicle,
  HazardZone,
  MapNode,
  RoadCorridor,
  ScenarioTriggerType,
  SupplyCategory,
} from '../types/logistics.ts';

export const SUPPLY_LABELS: Record<SupplyCategory, string> = {
  medical_kits: 'Trauma & Medical Kits',
  potable_water: 'Potable Water Pallets',
  food_rations: 'MRE Food Rations',
  generators: 'Portable Generators',
};

export const SUPPLY_UNITS: Record<SupplyCategory, string> = {
  medical_kits: 'kits',
  potable_water: 'pallets',
  food_rations: 'cases',
  generators: 'units',
};

/**
 * Generates the initial baseline CrisisWorldState for the Cascadia Basin grid.
 */
export function createInitialWorldState(): CrisisWorldState {
  const now = new Date().toISOString();

  const nodes: MapNode[] = [
    {
      id: 'hub-north',
      name: 'North Ridge Depot',
      code: 'DEP-N1',
      type: 'warehouse',
      coordinates: { x: 175, y: 98 },
      elevationMeters: 215,
      operationalStatus: 'operational',
      inventory: [
        { category: 'medical_kits', label: 'Trauma & Medical Kits', quantity: 620, unit: 'kits', expiryHours: 96, priorityFlag: 'high' },
        { category: 'potable_water', label: 'Potable Water Pallets', quantity: 940, unit: 'pallets', expiryHours: 720, priorityFlag: 'nominal' },
        { category: 'food_rations', label: 'MRE Food Rations', quantity: 1100, unit: 'cases', expiryHours: 1440, priorityFlag: 'nominal' },
        { category: 'generators', label: 'Portable Generators', quantity: 28, unit: 'units', expiryHours: 4320, priorityFlag: 'moderate' },
      ],
    },
    {
      id: 'hub-east',
      name: 'Eastport Logistics Hub',
      code: 'DEP-E2',
      type: 'warehouse',
      coordinates: { x: 830, y: 145 },
      elevationMeters: 42,
      operationalStatus: 'operational',
      inventory: [
        { category: 'medical_kits', label: 'Trauma & Medical Kits', quantity: 410, unit: 'kits', expiryHours: 36, priorityFlag: 'critical' },
        { category: 'potable_water', label: 'Potable Water Pallets', quantity: 1200, unit: 'pallets', expiryHours: 480, priorityFlag: 'nominal' },
        { category: 'food_rations', label: 'MRE Food Rations', quantity: 860, unit: 'cases', expiryHours: 960, priorityFlag: 'nominal' },
        { category: 'generators', label: 'Portable Generators', quantity: 16, unit: 'units', expiryHours: 4320, priorityFlag: 'moderate' },
      ],
    },
    {
      id: 'hub-west',
      name: 'Westgate Medical Reserve',
      code: 'DEP-W3',
      type: 'warehouse',
      coordinates: { x: 118, y: 425 },
      elevationMeters: 168,
      operationalStatus: 'operational',
      inventory: [
        { category: 'medical_kits', label: 'Trauma & Medical Kits', quantity: 540, unit: 'kits', expiryHours: 24, priorityFlag: 'critical' },
        { category: 'potable_water', label: 'Potable Water Pallets', quantity: 420, unit: 'pallets', expiryHours: 720, priorityFlag: 'nominal' },
        { category: 'food_rations', label: 'MRE Food Rations', quantity: 380, unit: 'cases', expiryHours: 1200, priorityFlag: 'nominal' },
        { category: 'generators', label: 'Portable Generators', quantity: 22, unit: 'units', expiryHours: 4320, priorityFlag: 'high' },
      ],
    },
    {
      id: 'jct-ridge',
      name: 'Ridgeway Bypass Junction',
      code: 'JCT-R1',
      type: 'junction',
      coordinates: { x: 430, y: 122 },
      elevationMeters: 194,
      operationalStatus: 'operational',
    },
    {
      id: 'jct-hwy44',
      name: 'Highway 44 Interchange',
      code: 'JCT-44',
      type: 'junction',
      coordinates: { x: 515, y: 295 },
      elevationMeters: 18,
      operationalStatus: 'operational',
    },
    {
      id: 'jct-bridge',
      name: 'River Crossing Bridge',
      code: 'BRG-09',
      type: 'junction',
      coordinates: { x: 355, y: 390 },
      elevationMeters: 22,
      operationalStatus: 'operational',
    },
    {
      id: 'hosp-central',
      name: 'St. Jude Central Trauma',
      code: 'HSP-01',
      type: 'hospital',
      coordinates: { x: 565, y: 455 },
      elevationMeters: 48,
      populationAffected: 640,
      operationalStatus: 'strained',
      deficits: [
        { category: 'medical_kits', requiredQuantity: 240, fulfilledQuantity: 0, urgency: 'critical' },
        { category: 'generators', requiredQuantity: 8, fulfilledQuantity: 0, urgency: 'high' },
      ],
      sosActive: false,
    },
    {
      id: 'hosp-river',
      name: 'Riverbend Regional Hospital',
      code: 'HSP-02',
      type: 'hospital',
      coordinates: { x: 760, y: 372 },
      elevationMeters: 29,
      populationAffected: 490,
      operationalStatus: 'strained',
      deficits: [
        { category: 'potable_water', requiredQuantity: 320, fulfilledQuantity: 0, urgency: 'high' },
        { category: 'medical_kits', requiredQuantity: 180, fulfilledQuantity: 0, urgency: 'high' },
      ],
      sosActive: false,
    },
    {
      id: 'shlt-harbor',
      name: 'Harborview Civic Shelter',
      code: 'SHL-01',
      type: 'shelter',
      coordinates: { x: 865, y: 525 },
      elevationMeters: 34,
      populationAffected: 420,
      operationalStatus: 'strained',
      deficits: [
        { category: 'potable_water', requiredQuantity: 280, fulfilledQuantity: 0, urgency: 'moderate' },
        { category: 'food_rations', requiredQuantity: 260, fulfilledQuantity: 0, urgency: 'moderate' },
      ],
    },
    {
      id: 'shlt-oak',
      name: 'Oakridge High Gymnasium',
      code: 'SHL-02',
      type: 'shelter',
      coordinates: { x: 295, y: 245 },
      elevationMeters: 142,
      populationAffected: 290,
      operationalStatus: 'operational',
      deficits: [
        { category: 'food_rations', requiredQuantity: 190, fulfilledQuantity: 0, urgency: 'moderate' },
        { category: 'generators', requiredQuantity: 6, fulfilledQuantity: 0, urgency: 'high' },
      ],
    },
    {
      id: 'shlt-valley',
      name: 'Cedar Valley Relief Camp',
      code: 'SHL-03',
      type: 'shelter',
      coordinates: { x: 255, y: 538 },
      elevationMeters: 95,
      populationAffected: 350,
      operationalStatus: 'strained',
      deficits: [
        { category: 'potable_water', requiredQuantity: 220, fulfilledQuantity: 0, urgency: 'high' },
      ],
    },
  ];

  const corridors: RoadCorridor[] = [
    { id: 'cor-north-ridge', name: 'North Crest Hwy', fromNodeId: 'hub-north', toNodeId: 'jct-ridge', distanceKm: 18, baseTravelMinutes: 20, status: 'open' },
    { id: 'cor-north-oak', name: 'Oakridge Access Rd', fromNodeId: 'hub-north', toNodeId: 'shlt-oak', distanceKm: 15, baseTravelMinutes: 17, status: 'open' },
    { id: 'cor-ridge-east', name: 'East Basin Expressway', fromNodeId: 'jct-ridge', toNodeId: 'hub-east', distanceKm: 28, baseTravelMinutes: 27, status: 'open' },
    { id: 'cor-ridge-hwy44', name: 'Highway 44 North', fromNodeId: 'jct-ridge', toNodeId: 'jct-hwy44', distanceKm: 14, baseTravelMinutes: 15, status: 'open' },
    { id: 'cor-east-hwy44', name: 'Highway 44 East', fromNodeId: 'hub-east', toNodeId: 'jct-hwy44', distanceKm: 22, baseTravelMinutes: 21, status: 'open' },
    { id: 'cor-east-river', name: 'Portside River Rd', fromNodeId: 'hub-east', toNodeId: 'hosp-river', distanceKm: 17, baseTravelMinutes: 19, status: 'open' },
    { id: 'cor-oak-hwy44', name: 'Midtown Link', fromNodeId: 'shlt-oak', toNodeId: 'jct-hwy44', distanceKm: 16, baseTravelMinutes: 18, status: 'open' },
    { id: 'cor-oak-bridge', name: 'West River Parkway', fromNodeId: 'shlt-oak', toNodeId: 'jct-bridge', distanceKm: 13, baseTravelMinutes: 15, status: 'open' },
    { id: 'cor-oak-west', name: 'Foothills Bypass', fromNodeId: 'shlt-oak', toNodeId: 'hub-west', distanceKm: 21, baseTravelMinutes: 23, status: 'open' },
    { id: 'cor-hwy44-central', name: 'Highway 44 South', fromNodeId: 'jct-hwy44', toNodeId: 'hosp-central', distanceKm: 12, baseTravelMinutes: 14, status: 'open' },
    { id: 'cor-hwy44-river', name: 'Riverfront Connector', fromNodeId: 'jct-hwy44', toNodeId: 'hosp-river', distanceKm: 18, baseTravelMinutes: 19, status: 'open' },
    { id: 'cor-bridge-central', name: 'Bridge Crossing Arterial', fromNodeId: 'jct-bridge', toNodeId: 'hosp-central', distanceKm: 15, baseTravelMinutes: 17, status: 'open' },
    { id: 'cor-west-bridge', name: 'Westgate Causeway', fromNodeId: 'hub-west', toNodeId: 'jct-bridge', distanceKm: 16, baseTravelMinutes: 18, status: 'open' },
    { id: 'cor-west-valley', name: 'Cedar Ridge Trail', fromNodeId: 'hub-west', toNodeId: 'shlt-valley', distanceKm: 14, baseTravelMinutes: 16, status: 'open' },
    { id: 'cor-valley-central', name: 'South Basin Loop', fromNodeId: 'shlt-valley', toNodeId: 'hosp-central', distanceKm: 23, baseTravelMinutes: 24, status: 'open' },
    { id: 'cor-central-river', name: 'Central Medical Corridor', fromNodeId: 'hosp-central', toNodeId: 'hosp-river', distanceKm: 16, baseTravelMinutes: 18, status: 'open' },
    { id: 'cor-central-harbor', name: 'Harbor Causeway', fromNodeId: 'hosp-central', toNodeId: 'shlt-harbor', distanceKm: 21, baseTravelMinutes: 22, status: 'open' },
    { id: 'cor-river-harbor', name: 'Coastal Relief Route', fromNodeId: 'hosp-river', toNodeId: 'shlt-harbor', distanceKm: 14, baseTravelMinutes: 16, status: 'open' },
  ];

  const hazards: HazardZone[] = [
    {
      id: 'haz-storm-advisory',
      name: 'Lower Basin Rainfall Cell',
      type: 'storm_surge',
      severity: 'moderate',
      polygon: [
        { x: 645, y: 240 },
        { x: 755, y: 255 },
        { x: 730, y: 325 },
        { x: 630, y: 305 },
      ],
      center: { x: 690, y: 280 },
      affectedCorridorIds: ['cor-hwy44-river'],
      advisory: 'Standing water reported along Riverfront Connector. High-clearance caution advised.',
      active: true,
      timestamp: now,
    },
  ];

  // Mark initial advisory degraded corridor
  const corridorsWithBaselineHazard = corridors.map((cor) =>
    cor.id === 'cor-hwy44-river'
      ? { ...cor, status: 'degraded' as const, hazardId: 'haz-storm-advisory', floodDepthCm: 24 }
      : cor
  );

  const vehicles: FleetVehicle[] = [
    {
      id: 'veh-trk-01',
      callsign: 'TRK-01',
      vehicleType: 'heavy_truck',
      currentNodeId: 'hub-north',
      position: { x: 175, y: 98 },
      fuelPercent: 89,
      maxRangeKm: 240,
      payloadCapacityUnits: 1200,
      highClearance: false,
      status: 'idle',
      activeRouteNodeIds: [],
      routeProgress: 0,
    },
    {
      id: 'veh-med-02',
      callsign: 'MED-02',
      vehicleType: 'medical_carrier',
      currentNodeId: 'hub-west',
      position: { x: 118, y: 425 },
      fuelPercent: 84,
      maxRangeKm: 210,
      payloadCapacityUnits: 650,
      highClearance: false,
      status: 'idle',
      activeRouteNodeIds: [],
      routeProgress: 0,
    },
    {
      id: 'veh-van-03',
      callsign: 'VAN-03',
      vehicleType: 'utility_van',
      currentNodeId: 'hub-east',
      position: { x: 830, y: 145 },
      fuelPercent: 78,
      maxRangeKm: 190,
      payloadCapacityUnits: 850,
      highClearance: false,
      status: 'idle',
      activeRouteNodeIds: [],
      routeProgress: 0,
    },
    {
      id: 'veh-trk-04',
      callsign: 'TRK-04',
      vehicleType: 'high_clearance_6x6',
      currentNodeId: 'hub-north',
      position: { x: 175, y: 98 },
      fuelPercent: 94,
      maxRangeKm: 280,
      payloadCapacityUnits: 1500,
      highClearance: true,
      status: 'idle',
      activeRouteNodeIds: [],
      routeProgress: 0,
    },
  ];

  return {
    nodes,
    corridors: corridorsWithBaselineHazard,
    hazards,
    vehicles,
    dispatches: [],
  };
}

/**
 * Applies a live chaos scenario mutation to the current CrisisWorldState so the
 * multi-agent network can autonomously detect and recover from the disruption.
 */
export function applyScenarioChaos(
  state: CrisisWorldState,
  trigger: ScenarioTriggerType
): { nextState: CrisisWorldState; eventLog: AgentLogEntry } {
  const now = new Date().toISOString();

  if (trigger === 'flash_flood_hwy44') {
    const floodHazard: HazardZone = {
      id: 'haz-flood-hwy44',
      name: 'Highway 44 Flash Flood Surge',
      type: 'flash_flood',
      severity: 'critical',
      polygon: [
        { x: 445, y: 228 },
        { x: 598, y: 235 },
        { x: 610, y: 365 },
        { x: 440, y: 358 },
      ],
      center: { x: 522, y: 296 },
      affectedCorridorIds: [
        'cor-ridge-hwy44',
        'cor-east-hwy44',
        'cor-hwy44-central',
        'cor-oak-hwy44',
      ],
      advisory: 'Flash flood submerged Highway 44 Interchange (145 cm water depth). Corridor closed to all surface vehicles.',
      active: true,
      timestamp: now,
    };

    const existingFiltered = state.hazards.filter((h) => h.id !== floodHazard.id);
    const corridors = state.corridors.map((cor) => {
      if (floodHazard.affectedCorridorIds.includes(cor.id)) {
        return {
          ...cor,
          status: 'blocked' as const,
          hazardId: floodHazard.id,
          floodDepthCm: 145,
        };
      }
      return cor;
    });

    const nodes = state.nodes.map((node) =>
      node.id === 'jct-hwy44'
        ? { ...node, operationalStatus: 'critical' as const }
        : node
    );

    return {
      nextState: {
        ...state,
        nodes,
        corridors,
        hazards: [...existingFiltered, floodHazard],
      },
      eventLog: {
        id: `chaos-${Date.now()}`,
        timestamp: now,
        agent: 'weather',
        actionType: 'assessment',
        targetAgent: 'routing',
        summary: 'Flash flood inundated Highway 44 Interchange (4 corridors blocked)',
        detail: 'Water depth reached 145 cm across Highway 44 North, South, East, and Midtown Link. Alerting Route Optimization Agent for immediate detour calculation.',
        severity: 'critical',
      },
    };
  }

  if (trigger === 'warehouse_stockout') {
    const nodes = state.nodes.map((node) => {
      if (node.id !== 'hub-east' || !node.inventory) return node;
      return {
        ...node,
        operationalStatus: 'depleted' as const,
        inventory: node.inventory.map((item) =>
          item.category === 'medical_kits' || item.category === 'potable_water'
            ? { ...item, quantity: 0, priorityFlag: 'critical' as const }
            : item
        ),
      };
    });

    return {
      nextState: {
        ...state,
        nodes,
      },
      eventLog: {
        id: `chaos-${Date.now()}`,
        timestamp: now,
        agent: 'inventory',
        actionType: 'conflict_resolution',
        targetAgent: 'coordinator',
        summary: 'Eastport Logistics Hub reported critical stockout (Medical Kits & Water at 0)',
        detail: 'Power failure compromised cold storage and municipal pumping at DEP-E2. Requesting Coordinator Agent to re-source from North Ridge Depot and Westgate Medical Reserve.',
        severity: 'critical',
      },
    };
  }

  if (trigger === 'critical_hospital_sos') {
    const nodes = state.nodes.map((node) => {
      if (node.id !== 'hosp-river') return node;
      const existingDeficits = node.deficits ?? [];
      const hasGenerators = existingDeficits.some((d) => d.category === 'generators');
      const updatedDeficits = existingDeficits.map((d) =>
        d.category === 'medical_kits'
          ? { ...d, requiredQuantity: d.requiredQuantity + 260, urgency: 'critical' as const }
          : d
      );
      if (!hasGenerators) {
        updatedDeficits.push({
          category: 'generators',
          requiredQuantity: 10,
          fulfilledQuantity: 0,
          urgency: 'critical',
        });
      }
      return {
        ...node,
        operationalStatus: 'critical' as const,
        sosActive: true,
        sosMessage: 'ICU backup power failing — urgent trauma kits & portable generators required within 45 min.',
        deficits: updatedDeficits,
      };
    });

    return {
      nextState: {
        ...state,
        nodes,
      },
      eventLog: {
        id: `chaos-${Date.now()}`,
        timestamp: now,
        agent: 'coordinator',
        actionType: 'handoff',
        targetAgent: 'inventory',
        summary: 'CRITICAL SOS received from Riverbend Regional Hospital (ICU backup failing)',
        detail: 'HSP-02 escalated to Tier-1 life-safety priority: +260 Trauma Kits and 10 Portable Generators required immediately.',
        severity: 'critical',
      },
    };
  }

  if (trigger === 'bridge_collapse') {
    const quakeHazard: HazardZone = {
      id: 'haz-quake-bridge',
      name: 'River Crossing Structural Failure',
      type: 'earthquake_damage',
      severity: 'critical',
      polygon: [
        { x: 298, y: 342 },
        { x: 418, y: 342 },
        { x: 425, y: 440 },
        { x: 295, y: 438 },
      ],
      center: { x: 358, y: 390 },
      affectedCorridorIds: ['cor-oak-bridge', 'cor-bridge-central', 'cor-west-bridge'],
      advisory: 'M5.6 aftershock sheared River Crossing Bridge expansion joints. All 3 bridge approaches closed.',
      active: true,
      timestamp: now,
    };

    const existingFiltered = state.hazards.filter((h) => h.id !== quakeHazard.id);
    const corridors = state.corridors.map((cor) => {
      if (quakeHazard.affectedCorridorIds.includes(cor.id)) {
        return { ...cor, status: 'blocked' as const, hazardId: quakeHazard.id };
      }
      if (cor.id === 'cor-valley-central') {
        return { ...cor, status: 'degraded' as const, hazardId: quakeHazard.id };
      }
      return cor;
    });

    const nodes = state.nodes.map((node) =>
      node.id === 'jct-bridge'
        ? { ...node, operationalStatus: 'critical' as const }
        : node
    );

    return {
      nextState: {
        ...state,
        nodes,
        corridors,
        hazards: [...existingFiltered, quakeHazard],
      },
      eventLog: {
        id: `chaos-${Date.now()}`,
        timestamp: now,
        agent: 'weather',
        actionType: 'assessment',
        targetAgent: 'routing',
        summary: 'Seismic structural failure closed River Crossing Bridge (BRG-09)',
        detail: 'Three bridge approaches severed. South Basin Loop degraded by debris; routing vehicles through Cedar Ridge Trail or North Crest bypass.',
        severity: 'critical',
      },
    };
  }

  return {
    nextState: state,
    eventLog: {
      id: `sync-${Date.now()}`,
      timestamp: now,
      agent: 'coordinator',
      actionType: 'assessment',
      summary: 'Manual orchestration cycle initiated across all 4 agents',
      detail: 'Evaluating active weather polygons, depot stock levels, and fleet telemetry in parallel.',
      severity: 'nominal',
    },
  };
}
