/**
 * @fileoverview Root Crisis Command Application for AegisRelief.
 * Coordinates real-time multi-agent orchestration via /api/agents/orchestrate,
 * live geospatial vehicle telemetry animation, HITL approval & override flows,
 * and client-side URL routing including /diagnostics.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AgentTerminal } from './components/dashboard/AgentTerminal.tsx';
import { DiagnosticsPanel } from './components/dashboard/DiagnosticsPanel.tsx';
import { DispatchQueue } from './components/dashboard/DispatchQueue.tsx';
import { FleetInventoryView } from './components/dashboard/FleetInventoryView.tsx';
import { ScenarioControls } from './components/dashboard/ScenarioControls.tsx';
import { TacticalMap } from './components/dashboard/TacticalMap.tsx';
import {
  TopNavigation,
  type ActiveRoute,
} from './components/dashboard/TopNavigation.tsx';
import { findShortestPath } from './lib/agents/routingAgent.ts';
import {
  applyScenarioChaos,
  createInitialWorldState,
  SUPPLY_LABELS,
} from './lib/networkData.ts';
import type {
  AgentLogEntry,
  ControlMode,
  CrisisWorldState,
  DispatchManifest,
  EngineMode,
  FleetVehicle,
  GeoPoint,
  OrchestrationResponsePayload,
  ScenarioTriggerType,
} from './types/logistics.ts';

function routeFromPathname(pathname: string): ActiveRoute {
  if (pathname.startsWith('/diagnostics')) return 'diagnostics';
  if (pathname.startsWith('/fleet')) return 'fleet';
  if (pathname.startsWith('/dispatches')) return 'dispatches';
  return 'command';
}

function pathnameFromRoute(route: ActiveRoute): string {
  if (route === 'diagnostics') return '/diagnostics';
  if (route === 'fleet') return '/fleet';
  if (route === 'dispatches') return '/dispatches';
  return '/';
}

/**
 * Interpolates a 2D point along a multi-hop polyline given normalized progress [0..1].
 */
function interpolateAlongRoute(
  points: readonly GeoPoint[],
  progress: number
): GeoPoint {
  if (points.length === 0) return { x: 0, y: 0 };
  if (points.length === 1 || progress <= 0) return points[0];
  if (progress >= 1) return points[points.length - 1];

  const segmentLengths: number[] = [];
  let totalLength = 0;
  for (let i = 0; i < points.length - 1; i += 1) {
    const len = Math.hypot(
      points[i + 1].x - points[i].x,
      points[i + 1].y - points[i].y
    );
    segmentLengths.push(len);
    totalLength += len;
  }

  if (totalLength === 0) return points[0];
  let targetDist = progress * totalLength;

  for (let i = 0; i < segmentLengths.length; i += 1) {
    const segLen = segmentLengths[i];
    if (targetDist <= segLen || i === segmentLengths.length - 1) {
      const ratio = segLen > 0 ? targetDist / segLen : 0;
      return {
        x: points[i].x + (points[i + 1].x - points[i].x) * ratio,
        y: points[i].y + (points[i + 1].y - points[i].y) * ratio,
      };
    }
    targetDist -= segLen;
  }

  return points[points.length - 1];
}

export default function App(): React.ReactElement {
  const [activeRoute, setActiveRoute] = useState<ActiveRoute>(() =>
    routeFromPathname(window.location.pathname)
  );
  const [worldState, setWorldState] = useState<CrisisWorldState>(() =>
    createInitialWorldState()
  );
  const [controlMode, setControlMode] = useState<ControlMode>('autonomous');
  const [logs, setLogs] = useState<readonly AgentLogEntry[]>([]);
  const [engineMode, setEngineMode] = useState<EngineMode>('gemini-live');
  const [modelUsed, setModelUsed] = useState<string>('gemini-4-hydrogen');
  const [fallbackReason, setFallbackReason] = useState<string | undefined>(
    undefined
  );
  const [lastLatencyMs, setLastLatencyMs] = useState<number | null>(null);
  const [parallelPhaseMs, setParallelPhaseMs] = useState<number | null>(null);
  const [coordinatorSummary, setCoordinatorSummary] = useState<string>(
    'Initializing 4-agent crisis coordination network...'
  );
  const [isOrchestrating, setIsOrchestrating] = useState<boolean>(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [highlightedDispatchId, setHighlightedDispatchId] = useState<
    string | null
  >(null);

  // Sync URL navigation cleanly
  useEffect(() => {
    const onPopState = (): void => {
      setActiveRoute(routeFromPathname(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleNavigate = useCallback((route: ActiveRoute): void => {
    setActiveRoute(route);
    const nextPath = pathnameFromRoute(route);
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
  }, []);

  /**
   * Executes server-side multi-agent orchestration via POST /api/agents/orchestrate.
   */
  const executeOrchestration = useCallback(
    async (
      targetState: CrisisWorldState,
      trigger: ScenarioTriggerType,
      mode: ControlMode,
      operatorDirective?: string,
      prependedLog?: AgentLogEntry
    ): Promise<void> => {
      setIsOrchestrating(true);
      setApiError(null);

      try {
        const response = await fetch('/api/agents/orchestrate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            trigger,
            controlMode: mode,
            operatorDirective: operatorDirective ?? '',
            worldState: targetState,
          }),
        });

        if (!response.ok) {
          const errBody = (await response.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(
            errBody.error ?? `Server returned HTTP ${response.status}`
          );
        }

        const data = (await response.json()) as OrchestrationResponsePayload;

        setEngineMode(data.engineMode);
        setModelUsed(data.modelUsed);
        setFallbackReason(data.fallbackReason);
        setLastLatencyMs(data.executionTimeMs);
        setParallelPhaseMs(data.parallelPhaseMs);
        setCoordinatorSummary(data.coordinatorSummary);

        // Apply newly generated dispatches & assign vehicles on the tactical grid
        setWorldState((prev) => {
          const base = targetState;
          const nodeById = new Map(base.nodes.map((n) => [n.id, n]));
          const dispatchByVehicle = new Map<string, DispatchManifest>();
          for (const d of data.newDispatches) {
            dispatchByVehicle.set(d.vehicleId, d);
          }

          // Reserve stock for immediately launched dispatches
          const stockDeductions = new Map<string, number>();
          for (const d of data.newDispatches) {
            if (!d.requiresApproval) {
              const key = `${d.sourceNodeId}:${d.supplyCategory}`;
              stockDeductions.set(key, (stockDeductions.get(key) ?? 0) + d.quantity);
            }
          }

          const updatedNodes = base.nodes.map((node) => {
            if (node.type !== 'warehouse' || !node.inventory) return node;
            return {
              ...node,
              inventory: node.inventory.map((item) => {
                const deducted =
                  stockDeductions.get(`${node.id}:${item.category}`) ?? 0;
                return deducted > 0
                  ? { ...item, quantity: Math.max(0, item.quantity - deducted) }
                  : item;
              }),
            };
          });

          const updatedVehicles: FleetVehicle[] = base.vehicles.map((veh) => {
            const assigned = dispatchByVehicle.get(veh.id);
            if (!assigned) return veh;
            const startCoord =
              nodeById.get(assigned.sourceNodeId)?.coordinates ?? veh.position;
            return {
              ...veh,
              currentNodeId: assigned.sourceNodeId,
              position: startCoord,
              activeDispatchId: assigned.id,
              activeRouteNodeIds: assigned.routeNodeIds,
              routeProgress: 0,
              status: assigned.requiresApproval
                ? 'awaiting_approval'
                : assigned.blockedCorridorsAvoided.length > 0
                ? 'rerouting'
                : 'en_route',
            };
          });

          // Retain delivered history alongside newly orchestrated orders
          const deliveredHistory = prev.dispatches
            .filter((d) => d.status === 'delivered')
            .slice(0, 8);

          return {
            ...base,
            nodes: updatedNodes,
            vehicles: updatedVehicles,
            dispatches: [...data.newDispatches, ...deliveredHistory],
          };
        });

        setLogs((prev) => {
          const incoming = prependedLog
            ? [prependedLog, ...data.logs]
            : [...data.logs];
          return [...incoming.reverse(), ...prev].slice(0, 60);
        });
      } catch (err) {
        setApiError(
          err instanceof Error
            ? err.message
            : 'Unable to reach orchestration API.'
        );
      } finally {
        setIsOrchestrating(false);
      }
    },
    []
  );

  // Initial orchestration boot on mount
  useEffect(() => {
    const initial = createInitialWorldState();
    void executeOrchestration(initial, 'routine_sync', 'autonomous');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Real-time vehicle telemetry motion ticker
  useEffect(() => {
    const timer = window.setInterval(() => {
      setWorldState((prev) => {
        const hasMoving = prev.vehicles.some(
          (v) =>
            (v.status === 'en_route' || v.status === 'rerouting') &&
            v.activeRouteNodeIds.length >= 2
        );
        if (!hasMoving) return prev;

        const nodeById = new Map(prev.nodes.map((n) => [n.id, n]));
        const newlyDeliveredDispatchIds = new Set<string>();

        const nextVehicles = prev.vehicles.map((veh): FleetVehicle => {
          if (
            (veh.status !== 'en_route' && veh.status !== 'rerouting') ||
            veh.activeRouteNodeIds.length < 2
          ) {
            return veh;
          }

          const nextProgress = Math.min(1, veh.routeProgress + 0.035);
          const routeCoords = veh.activeRouteNodeIds
            .map((nid) => nodeById.get(nid)?.coordinates)
            .filter((pt): pt is GeoPoint => Boolean(pt));

          const nextPos = interpolateAlongRoute(routeCoords, nextProgress);

          if (nextProgress >= 1) {
            if (veh.activeDispatchId) {
              newlyDeliveredDispatchIds.add(veh.activeDispatchId);
            }
            const destId =
              veh.activeRouteNodeIds[veh.activeRouteNodeIds.length - 1];
            return {
              ...veh,
              currentNodeId: destId,
              position: nextPos,
              routeProgress: 1,
              status: 'idle',
              fuelPercent: Math.max(18, veh.fuelPercent - 4),
              activeDispatchId: undefined,
              activeRouteNodeIds: [],
            };
          }

          return {
            ...veh,
            position: nextPos,
            routeProgress: nextProgress,
          };
        });

        if (newlyDeliveredDispatchIds.size === 0) {
          return { ...prev, vehicles: nextVehicles };
        }

        const deliveredDispatches = prev.dispatches.filter((d) =>
          newlyDeliveredDispatchIds.has(d.id)
        );

        const nextDispatches = prev.dispatches.map((d) =>
          newlyDeliveredDispatchIds.has(d.id)
            ? { ...d, status: 'delivered' as const }
            : d
        );

        const nextNodes = prev.nodes.map((node) => {
          const arrivals = deliveredDispatches.filter(
            (d) => d.destinationNodeId === node.id
          );
          if (arrivals.length === 0 || !node.deficits) return node;

          const updatedDeficits = node.deficits.map((def) => {
            const added = arrivals
              .filter((a) => a.supplyCategory === def.category)
              .reduce((sum, a) => sum + a.quantity, 0);
            return added > 0
              ? {
                  ...def,
                  fulfilledQuantity: Math.min(
                    def.requiredQuantity,
                    def.fulfilledQuantity + added
                  ),
                }
              : def;
          });

          const allSatisfied = updatedDeficits.every(
            (d) => d.fulfilledQuantity >= d.requiredQuantity
          );

          return {
            ...node,
            deficits: updatedDeficits,
            sosActive: allSatisfied ? false : node.sosActive,
            operationalStatus: allSatisfied
              ? ('operational' as const)
              : node.operationalStatus,
          };
        });

        return {
          ...prev,
          nodes: nextNodes,
          vehicles: nextVehicles,
          dispatches: nextDispatches,
        };
      });
    }, 650);

    return () => window.clearInterval(timer);
  }, []);

  const handleTriggerScenario = useCallback(
    (trigger: ScenarioTriggerType, directive?: string): void => {
      const { nextState, eventLog } = applyScenarioChaos(worldState, trigger);
      setWorldState(nextState);
      void executeOrchestration(
        nextState,
        trigger,
        controlMode,
        directive,
        eventLog
      );
    },
    [worldState, controlMode, executeOrchestration]
  );

  const handleResetScenario = useCallback((): void => {
    const fresh = createInitialWorldState();
    setWorldState(fresh);
    setSelectedNodeId(null);
    setHighlightedDispatchId(null);
    setLogs([]);
    void executeOrchestration(fresh, 'routine_sync', controlMode);
  }, [controlMode, executeOrchestration]);

  const handleRunOrchestration = useCallback((): void => {
    void executeOrchestration(worldState, 'routine_sync', controlMode);
  }, [worldState, controlMode, executeOrchestration]);

  // HITL Approve & Launch handler
  const handleApproveDispatch = useCallback((dispatchId: string): void => {
    let approvedManifest: DispatchManifest | undefined;

    setWorldState((prev) => {
      const target = prev.dispatches.find((d) => d.id === dispatchId);
      if (!target) return prev;
      approvedManifest = target;

      const nextStatus =
        target.blockedCorridorsAvoided.length > 0 ? 'rerouted' : 'en_route';

      const nextDispatches = prev.dispatches.map((d) =>
        d.id === dispatchId
          ? { ...d, status: nextStatus as DispatchManifest['status'], requiresApproval: false }
          : d
      );

      const nextNodes = prev.nodes.map((node) => {
        if (node.id !== target.sourceNodeId || !node.inventory) return node;
        return {
          ...node,
          inventory: node.inventory.map((item) =>
            item.category === target.supplyCategory
              ? { ...item, quantity: Math.max(0, item.quantity - target.quantity) }
              : item
          ),
        };
      });

      const nextVehicles = prev.vehicles.map((veh) =>
        veh.id === target.vehicleId
          ? {
              ...veh,
              status:
                target.blockedCorridorsAvoided.length > 0
                  ? ('rerouting' as const)
                  : ('en_route' as const),
              routeProgress: 0,
            }
          : veh
      );

      return {
        ...prev,
        nodes: nextNodes,
        vehicles: nextVehicles,
        dispatches: nextDispatches,
      };
    });

    if (approvedManifest) {
      const approved = approvedManifest;
      setLogs((prev) => [
        {
          id: `op-app-${Date.now()}`,
          timestamp: new Date().toISOString(),
          agent: 'coordinator',
          actionType: 'operator_override',
          summary: `Operator approved & launched ${approved.id} (${approved.vehicleCallsign})`,
          detail: `${approved.quantity} ${SUPPLY_LABELS[approved.supplyCategory]} released from ${approved.sourceName} -> ${approved.destinationName}.`,
          severity: 'nominal',
        },
        ...prev,
      ]);
    }
  }, []);

  // HITL Source Hub Override handler (recomputes safe Dijkstra route!)
  const handleOverrideHub = useCallback(
    (dispatchId: string, newHubId: string): void => {
      const target = worldState.dispatches.find((d) => d.id === dispatchId);
      const newHub = worldState.nodes.find((n) => n.id === newHubId);
      if (!target || !newHub) return;

      const recalc = findShortestPath(
        worldState.corridors,
        newHubId,
        target.destinationNodeId,
        { ignoreClosures: false }
      );

      if (!recalc.found) {
        setLogs((prev) => [
          {
            id: `op-err-${Date.now()}`,
            timestamp: new Date().toISOString(),
            agent: 'routing',
            actionType: 'conflict_resolution',
            summary: `Override rejected: no safe open route from ${newHub.name} to ${target.destinationName}`,
            detail: 'All connecting arteries from the selected override depot are currently blocked.',
            severity: 'critical',
          },
          ...prev,
        ]);
        return;
      }

      setWorldState((prev) => {
        const nextDispatches = prev.dispatches.map((d) =>
          d.id === dispatchId
            ? {
                ...d,
                sourceNodeId: newHub.id,
                sourceName: newHub.name,
                routeNodeIds: recalc.nodeIds,
                routeCorridorNames: recalc.corridorNames,
                distanceKm: recalc.distanceKm,
                etaMinutes: recalc.etaMinutes,
                status: 'rerouted' as const,
                requiresApproval: false,
                rationale: `Operator overrode source to ${newHub.name}. Route Optimizer recalculated safe path via ${recalc.corridorNames.join(' -> ')}.`,
              }
            : d
        );

        const nextVehicles = prev.vehicles.map((veh) =>
          veh.id === target.vehicleId
            ? {
                ...veh,
                currentNodeId: newHub.id,
                position: newHub.coordinates,
                activeRouteNodeIds: recalc.nodeIds,
                routeProgress: 0,
                status: 'rerouting' as const,
              }
            : veh
        );

        return {
          ...prev,
          vehicles: nextVehicles,
          dispatches: nextDispatches,
        };
      });

      setLogs((prev) => [
        {
          id: `op-ovr-${Date.now()}`,
          timestamp: new Date().toISOString(),
          agent: 'routing',
          actionType: 'operator_override',
          targetAgent: 'coordinator',
          summary: `Operator overrode ${target.id} source -> ${newHub.name} (${recalc.distanceKm} km, ETA ${recalc.etaMinutes} min)`,
          detail: `Reassigned ${target.vehicleCallsign} along ${recalc.corridorNames.join(' -> ')}.`,
          severity: 'high',
        },
        ...prev,
      ]);
    },
    [worldState]
  );

  // HITL Hold Order handler
  const handleHoldDispatch = useCallback((dispatchId: string): void => {
    setWorldState((prev) => {
      const target = prev.dispatches.find((d) => d.id === dispatchId);
      if (!target) return prev;
      return {
        ...prev,
        dispatches: prev.dispatches.map((d) =>
          d.id === dispatchId
            ? { ...d, status: 'overridden' as const, requiresApproval: false }
            : d
        ),
        vehicles: prev.vehicles.map((v) =>
          v.id === target.vehicleId
            ? { ...v, status: 'idle' as const, activeDispatchId: undefined, activeRouteNodeIds: [] }
            : v
        ),
      };
    });

    setLogs((prev) => [
      {
        id: `op-hold-${Date.now()}`,
        timestamp: new Date().toISOString(),
        agent: 'coordinator',
        actionType: 'operator_override',
        summary: `Operator placed dispatch ${dispatchId} on hold`,
        detail: 'Assigned vehicle returned to ready standby pool for reallocation.',
        severity: 'moderate',
      },
      ...prev,
    ]);
  }, []);

  // Derived operational metrics
  const warehouses = useMemo(
    () => worldState.nodes.filter((n) => n.type === 'warehouse'),
    [worldState.nodes]
  );

  const metrics = useMemo(() => {
    const activeConvoys = worldState.vehicles.filter(
      (v) => v.status === 'en_route' || v.status === 'rerouting'
    ).length;
    const pendingApprovals = worldState.dispatches.filter(
      (d) => d.status === 'pending_approval'
    ).length;
    const blockedCorridors = worldState.corridors.filter(
      (c) => c.status === 'blocked'
    ).length;
    const openDeficits = worldState.nodes
      .flatMap((n) => n.deficits ?? [])
      .filter((d) => d.requiredQuantity > d.fulfilledQuantity).length;
    return {
      activeConvoys,
      pendingApprovals,
      blockedCorridors,
      openDeficits,
    };
  }, [worldState]);

  return (
    <div className="min-h-screen bg-[#0B1120] text-[#F8FAFC]">
      <TopNavigation
        activeRoute={activeRoute}
        onNavigate={handleNavigate}
        onRunOrchestration={handleRunOrchestration}
        isOrchestrating={isOrchestrating}
        pendingApprovalCount={metrics.pendingApprovals}
      />

      <main className="mx-auto max-w-[1440px] px-6 py-6">
        {apiError && (
          <div
            role="alert"
            className="mb-5 rounded-lg border border-red-500/40 bg-red-950/40 px-4 py-3 text-xs text-red-200"
          >
            <strong>Orchestration Notice:</strong> {apiError}
          </div>
        )}

        {activeRoute === 'command' && (
          <div className="space-y-6">
            {/* Operational Overview Strip */}
            <section
              aria-label="Crisis Operations Summary"
              className="grid grid-cols-2 gap-4 lg:grid-cols-4"
            >
              <div className="rounded-lg border border-slate-800 bg-[#111827] px-4 py-3.5">
                <p className="text-xs text-slate-400">Open Relief Deficits</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-[#F8FAFC] tabular-nums">
                  {metrics.openDeficits}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Across 5 hospitals & shelters
                </p>
              </div>

              <div className="rounded-lg border border-slate-800 bg-[#111827] px-4 py-3.5">
                <p className="text-xs text-slate-400">Active Fleet Convoys</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-sky-400 tabular-nums">
                  {metrics.activeConvoys} / {worldState.vehicles.length}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Real-time telemetry active
                </p>
              </div>

              <div className="rounded-lg border border-slate-800 bg-[#111827] px-4 py-3.5">
                <p className="text-xs text-slate-400">Blocked Road Corridors</p>
                <p
                  className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
                    metrics.blockedCorridors > 0
                      ? 'text-red-400'
                      : 'text-emerald-400'
                  }`}
                >
                  {metrics.blockedCorridors}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Excluded by Route Optimizer
                </p>
              </div>

              <div className="rounded-lg border border-slate-800 bg-[#111827] px-4 py-3.5">
                <p className="text-xs text-slate-400">Awaiting Approval</p>
                <p
                  className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
                    metrics.pendingApprovals > 0
                      ? 'text-amber-400'
                      : 'text-[#F8FAFC]'
                  }`}
                >
                  {metrics.pendingApprovals}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Mode:{' '}
                  {controlMode === 'autonomous'
                    ? 'Autonomous'
                    : 'Human-in-the-Loop'}
                </p>
              </div>
            </section>

            {/* Scenario Simulator, HITL Switch & Engine Status */}
            <ScenarioControls
              controlMode={controlMode}
              onChangeControlMode={setControlMode}
              engineMode={engineMode}
              modelUsed={modelUsed}
              fallbackReason={fallbackReason}
              lastLatencyMs={lastLatencyMs}
              isOrchestrating={isOrchestrating}
              onTriggerScenario={handleTriggerScenario}
              onResetScenario={handleResetScenario}
            />

            {/* Coordinator Executive Brief */}
            <section
              aria-label="Coordinator Executive Summary"
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-[#0F172A] px-5 py-3 text-xs"
            >
              <p className="text-slate-200">
                <strong className="font-semibold text-sky-400">
                  Coordinator Brief:{' '}
                </strong>
                {coordinatorSummary}
              </p>
              {parallelPhaseMs !== null && (
                <span className="font-mono text-slate-400 tabular-nums whitespace-nowrap shrink-0">
                  Parallel sub-agents: {parallelPhaseMs} ms
                </span>
              )}
            </section>

            {/* Primary 2-Column Focal Workspace: Tactical Map + Multi-Agent Terminal */}
            <div className="grid grid-cols-1 items-stretch gap-6 xl:grid-cols-12">
              <div className="xl:col-span-8">
                <TacticalMap
                  worldState={worldState}
                  selectedNodeId={selectedNodeId}
                  onSelectNode={setSelectedNodeId}
                  highlightedDispatchId={highlightedDispatchId}
                />
              </div>

              <aside
                aria-label="Multi-Agent Activity Feed"
                className="xl:col-span-4"
              >
                <AgentTerminal logs={logs} />
              </aside>
            </div>

            {/* Dispatch Manifests & HITL Approval Queue */}
            <DispatchQueue
              dispatches={worldState.dispatches}
              warehouses={warehouses}
              highlightedDispatchId={highlightedDispatchId}
              onHighlightDispatch={setHighlightedDispatchId}
              onApproveDispatch={handleApproveDispatch}
              onOverrideHub={handleOverrideHub}
              onHoldDispatch={handleHoldDispatch}
            />
          </div>
        )}

        {activeRoute === 'fleet' && (
          <FleetInventoryView worldState={worldState} />
        )}

        {activeRoute === 'dispatches' && (
          <div className="space-y-6">
            <div>
              <h1 className="text-xl font-bold text-[#F8FAFC]">
                Dispatch Manifests & Operator Overrides
              </h1>
              <p className="mt-1 text-sm text-slate-400">
                Review autonomous routing rationales, approve high-priority allocations, or reroute vehicles to alternate depots.
              </p>
            </div>
            <DispatchQueue
              dispatches={worldState.dispatches}
              warehouses={warehouses}
              highlightedDispatchId={highlightedDispatchId}
              onHighlightDispatch={setHighlightedDispatchId}
              onApproveDispatch={handleApproveDispatch}
              onOverrideHub={handleOverrideHub}
              onHoldDispatch={handleHoldDispatch}
            />
          </div>
        )}

        {activeRoute === 'diagnostics' && <DiagnosticsPanel />}
      </main>
    </div>
  );
}
