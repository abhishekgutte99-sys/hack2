/**
 * @fileoverview Interactive Color-Blind Safe Tactical Geospatial Map.
 * Renders supply depots, hospitals, relief shelters, active disaster polygons
 * with diagonal hazard hatching, blocked vs. safe vs. rerouted corridors with
 * distinct patterns and icons, and smoothly animated live fleet markers.
 */

import {
  AlertTriangle,
  Building2,
  Package,
  ShieldAlert,
  Tent,
  X,
} from 'lucide-react';
import React, { useCallback, useMemo } from 'react';
import type {
  CrisisWorldState,
  DispatchManifest,
  MapNode,
} from '../../types/logistics.ts';
import { SUPPLY_LABELS } from '../../lib/networkData.ts';

interface TacticalMapProps {
  readonly worldState: CrisisWorldState;
  readonly selectedNodeId: string | null;
  readonly onSelectNode: (nodeId: string | null) => void;
  readonly highlightedDispatchId: string | null;
}

interface RouteOverlay {
  readonly dispatch: DispatchManifest;
  readonly points: string;
  readonly isRerouted: boolean;
  readonly isPending: boolean;
  readonly isHighlighted: boolean;
}

export const TacticalMap: React.FC<TacticalMapProps> = React.memo(
  ({ worldState, selectedNodeId, onSelectNode, highlightedDispatchId }) => {
    const nodeById = useMemo(
      () => new Map(worldState.nodes.map((n) => [n.id, n])),
      [worldState.nodes]
    );

    const routeOverlays = useMemo<readonly RouteOverlay[]>(() => {
      return worldState.dispatches
        .filter((d) => d.status !== 'delivered' && d.status !== 'overridden')
        .map((dispatch) => {
          const coords = dispatch.routeNodeIds
            .map((nid) => nodeById.get(nid)?.coordinates)
            .filter((pt): pt is { readonly x: number; readonly y: number } => Boolean(pt));

          const points = coords.map((pt) => `${pt.x},${pt.y}`).join(' ');
          return {
            dispatch,
            points,
            isRerouted:
              dispatch.blockedCorridorsAvoided.length > 0 ||
              dispatch.status === 'rerouted',
            isPending: dispatch.status === 'pending_approval',
            isHighlighted: highlightedDispatchId === dispatch.id,
          };
        })
        .filter((overlay) => overlay.points.length > 0);
    }, [worldState.dispatches, nodeById, highlightedDispatchId]);

    const selectedNode = useMemo<MapNode | null>(
      () => (selectedNodeId ? nodeById.get(selectedNodeId) ?? null : null),
      [selectedNodeId, nodeById]
    );

    const handleNodeKeyDown = useCallback(
      (event: React.KeyboardEvent<SVGGElement>, nodeId: string) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelectNode(selectedNodeId === nodeId ? null : nodeId);
        } else if (event.key === 'Escape') {
          onSelectNode(null);
        }
      },
      [onSelectNode, selectedNodeId]
    );

    const activeHazardCount = useMemo(
      () => worldState.hazards.filter((h) => h.active).length,
      [worldState.hazards]
    );

    const blockedCorridorCount = useMemo(
      () => worldState.corridors.filter((c) => c.status === 'blocked').length,
      [worldState.corridors]
    );

    return (
      <section
        aria-label="Interactive Tactical Relief Map"
        className="flex flex-col overflow-hidden rounded-lg border border-slate-800 bg-[#111827]"
      >
        {/* Map Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-[#F8FAFC]">
              Cascadia Basin Tactical Grid
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Select any depot, hospital, or shelter to inspect real-time inventory and routing telemetry.
            </p>
          </div>
          <div className="flex items-center gap-4 font-mono text-xs text-slate-300 tabular-nums">
            <span>
              Hazards:{' '}
              <strong
                className={
                  activeHazardCount > 1 ? 'text-red-400' : 'text-amber-400'
                }
              >
                {activeHazardCount}
              </strong>
            </span>
            <span aria-hidden="true" className="text-slate-600">
              ·
            </span>
            <span>
              Closures:{' '}
              <strong
                className={
                  blockedCorridorCount > 0 ? 'text-red-400' : 'text-emerald-400'
                }
              >
                {blockedCorridorCount}
              </strong>
            </span>
            <span aria-hidden="true" className="text-slate-600">
              ·
            </span>
            <span>
              Active Routes:{' '}
              <strong className="text-sky-400">{routeOverlays.length}</strong>
            </span>
          </div>
        </div>

        {/* Interactive SVG Canvas */}
        <div className="relative w-full bg-[#0B1120]">
          <svg
            viewBox="0 0 1000 620"
            role="img"
            aria-label="Geospatial emergency relief map showing supply depots, hospitals, shelters, disaster zones, road closures, and active delivery vehicles"
            className="block h-auto w-full select-none"
          >
            <defs>
              {/* Color-blind safe diagonal hatch pattern for flood/disaster polygons */}
              <pattern
                id="hazard-hatch-critical"
                width="12"
                height="12"
                patternTransform="rotate(45 0 0)"
                patternUnits="userSpaceOnUse"
              >
                <line
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="12"
                  stroke="#EF4444"
                  strokeWidth="2.5"
                  strokeOpacity="0.45"
                />
              </pattern>

              <pattern
                id="hazard-hatch-moderate"
                width="14"
                height="14"
                patternTransform="rotate(-45 0 0)"
                patternUnits="userSpaceOnUse"
              >
                <line
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="14"
                  stroke="#F59E0B"
                  strokeWidth="2"
                  strokeOpacity="0.35"
                />
              </pattern>

              {/* Subtle grid pattern */}
              <pattern
                id="tactical-grid"
                width="50"
                height="50"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M 50 0 L 0 0 0 50"
                  fill="none"
                  stroke="#1E293B"
                  strokeWidth="0.7"
                  strokeOpacity="0.55"
                />
              </pattern>

              {/* Directional arrow markers for safe & rerouted corridors */}
              <marker
                id="arrow-safe"
                viewBox="0 0 10 10"
                refX="6"
                refY="5"
                markerWidth="5"
                markerHeight="5"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#38BDF8" />
              </marker>
              <marker
                id="arrow-rerouted"
                viewBox="0 0 10 10"
                refX="6"
                refY="5"
                markerWidth="5"
                markerHeight="5"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#F59E0B" />
              </marker>
            </defs>

            {/* Base Tactical Grid */}
            <rect width="1000" height="620" fill="url(#tactical-grid)" />

            {/* Subtle Topographic Elevation Contours */}
            <g fill="none" stroke="#1E293B" strokeWidth="1" opacity="0.65">
              <ellipse cx="180" cy="110" rx="145" ry="82" />
              <ellipse cx="180" cy="110" rx="95" ry="52" />
              <ellipse cx="125" cy="435" rx="125" ry="88" />
            </g>

            {/* Cascadia River Basin Waterway */}
            <path
              d="M 380 -10 C 420 110, 480 185, 495 275 C 510 350, 390 365, 345 435 C 315 480, 385 565, 425 635"
              fill="none"
              stroke="#0E3A5C"
              strokeWidth="26"
              strokeLinecap="round"
              opacity="0.55"
            />
            <path
              d="M 380 -10 C 420 110, 480 185, 495 275 C 510 350, 390 365, 345 435 C 315 480, 385 565, 425 635"
              fill="none"
              stroke="#1D4ED8"
              strokeWidth="2"
              strokeDasharray="6 8"
              opacity="0.4"
            />

            {/* Coordinate Grid Axis Labels */}
            <g className="font-mono text-[10px]" fill="#475569">
              <text x="16" y="22">N 47°36&apos;</text>
              <text x="16" y="606">W 122°20&apos; · Grid Scale 1:50,000</text>
              <text x="892" y="22">SECTOR C-04</text>
            </g>

            {/* Active Disaster / Hazard Polygons */}
            {worldState.hazards
              .filter((h) => h.active)
              .map((hazard) => {
                const polyPoints = hazard.polygon
                  .map((p) => `${p.x},${p.y}`)
                  .join(' ');
                const isCritical = hazard.severity === 'critical';
                return (
                  <g key={hazard.id} aria-label={`Hazard zone: ${hazard.name}`}>
                    <polygon
                      points={polyPoints}
                      fill={
                        isCritical
                          ? 'url(#hazard-hatch-critical)'
                          : 'url(#hazard-hatch-moderate)'
                      }
                      stroke={isCritical ? '#EF4444' : '#F59E0B'}
                      strokeWidth={isCritical ? 2 : 1.5}
                      strokeDasharray={isCritical ? '7 4' : '4 4'}
                    />
                    <rect
                      x={hazard.center.x - 86}
                      y={hazard.center.y - 12}
                      width="172"
                      height="22"
                      rx="4"
                      fill="#0B1120"
                      fillOpacity="0.92"
                      stroke={isCritical ? '#EF4444' : '#F59E0B'}
                      strokeWidth="1"
                    />
                    <text
                      x={hazard.center.x}
                      y={hazard.center.y + 3}
                      textAnchor="middle"
                      fill={isCritical ? '#FCA5A5' : '#FCD34D'}
                      className="font-mono text-[10px] font-semibold"
                    >
                      {isCritical ? '▲ HAZARD: ' : '△ WATCH: '}
                      {hazard.name.slice(0, 18)}
                    </text>
                  </g>
                );
              })}

            {/* Base Road Corridors */}
            {worldState.corridors.map((cor) => {
              const from = nodeById.get(cor.fromNodeId);
              const to = nodeById.get(cor.toNodeId);
              if (!from || !to) return null;

              const midX = (from.coordinates.x + to.coordinates.x) / 2;
              const midY = (from.coordinates.y + to.coordinates.y) / 2;

              const isBlocked = cor.status === 'blocked';
              const isDegraded = cor.status === 'degraded';

              return (
                <g key={cor.id}>
                  <line
                    x1={from.coordinates.x}
                    y1={from.coordinates.y}
                    x2={to.coordinates.x}
                    y2={to.coordinates.y}
                    stroke={
                      isBlocked
                        ? '#EF4444'
                        : isDegraded
                        ? '#D97706'
                        : '#334155'
                    }
                    strokeWidth={isBlocked ? 3.5 : isDegraded ? 2.5 : 2}
                    strokeDasharray={
                      isBlocked ? '6 5' : isDegraded ? '9 4' : undefined
                    }
                    strokeOpacity={isBlocked ? 0.95 : 0.85}
                  />

                  {/* Explicit non-color-only closure marker (X icon + label) */}
                  {isBlocked && (
                    <g
                      transform={`translate(${midX}, ${midY})`}
                      aria-label={`Blocked corridor: ${cor.name}`}
                    >
                      <circle
                        r="10"
                        fill="#450A0A"
                        stroke="#EF4444"
                        strokeWidth="1.5"
                      />
                      <path
                        d="M -4 -4 L 4 4 M 4 -4 L -4 4"
                        stroke="#FCA5A5"
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                    </g>
                  )}

                  {/* Explicit degraded caution triangle marker */}
                  {isDegraded && (
                    <g
                      transform={`translate(${midX}, ${midY})`}
                      aria-label={`Degraded corridor: ${cor.name}`}
                    >
                      <polygon
                        points="0,-9 9,7 -9,7"
                        fill="#451A03"
                        stroke="#F59E0B"
                        strokeWidth="1.4"
                      />
                      <text
                        x="0"
                        y="4.5"
                        textAnchor="middle"
                        fill="#FDE68A"
                        className="font-mono text-[9px] font-bold"
                      >
                        !
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

            {/* Calculated Safe & Rerouted Active Dispatch Paths */}
            {routeOverlays.map((overlay) => {
              const strokeColor = overlay.isPending
                ? '#A78BFA'
                : overlay.isRerouted
                ? '#F59E0B'
                : '#38BDF8';

              return (
                <g key={overlay.dispatch.id}>
                  {/* Halo stroke for high contrast */}
                  <polyline
                    points={overlay.points}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth={overlay.isHighlighted ? 9 : 6}
                    strokeOpacity={overlay.isHighlighted ? 0.35 : 0.18}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {/* Primary directional route vector */}
                  <polyline
                    points={overlay.points}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth={overlay.isHighlighted ? 3.5 : 2.75}
                    strokeDasharray={
                      overlay.isPending
                        ? '4 6'
                        : overlay.isRerouted
                        ? '12 4'
                        : undefined
                    }
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    markerMid={
                      overlay.isRerouted
                        ? 'url(#arrow-rerouted)'
                        : 'url(#arrow-safe)'
                    }
                  />
                </g>
              );
            })}

            {/* Map Nodes: Distinct Shapes per Category (WCAG Non-Color Coding) */}
            {worldState.nodes.map((node) => {
              const isSelected = selectedNodeId === node.id;
              const { x, y } = node.coordinates;

              const statusColor =
                node.operationalStatus === 'critical' || node.sosActive
                  ? '#EF4444'
                  : node.operationalStatus === 'depleted'
                  ? '#F97316'
                  : node.operationalStatus === 'strained'
                  ? '#F59E0B'
                  : '#22C55E';

              return (
                <g
                  key={node.id}
                  transform={`translate(${x}, ${y})`}
                  role="button"
                  tabIndex={0}
                  aria-label={`${node.name} (${node.type}), status ${node.operationalStatus}${node.sosActive ? ', critical SOS active' : ''}`}
                  aria-pressed={isSelected}
                  onClick={() => onSelectNode(isSelected ? null : node.id)}
                  onKeyDown={(e) => handleNodeKeyDown(e, node.id)}
                  className="cursor-pointer focus:outline-none"
                >
                  {/* Selection ring */}
                  {isSelected && (
                    <circle
                      r="25"
                      fill="none"
                      stroke="#38BDF8"
                      strokeWidth="2"
                      strokeDasharray="4 3"
                    />
                  )}

                  {/* SOS High-Priority Ring */}
                  {node.sosActive && (
                    <g>
                      <circle
                        r="26"
                        fill="#EF4444"
                        fillOpacity="0.14"
                        stroke="#EF4444"
                        strokeWidth="1.5"
                      />
                      <rect
                        x="-20"
                        y="-38"
                        width="40"
                        height="16"
                        rx="3"
                        fill="#991B1B"
                        stroke="#FCA5A5"
                        strokeWidth="1"
                      />
                      <text
                        x="0"
                        y="-27"
                        textAnchor="middle"
                        fill="#FFFFFF"
                        className="font-mono text-[9px] font-bold"
                      >
                        SOS
                      </text>
                    </g>
                  )}

                  {/* Distinct node geometry */}
                  {node.type === 'warehouse' && (
                    <g>
                      <rect
                        x="-14"
                        y="-14"
                        width="28"
                        height="28"
                        rx="4"
                        fill="#0F172A"
                        stroke={statusColor}
                        strokeWidth="2"
                      />
                      <rect
                        x="-6"
                        y="-6"
                        width="12"
                        height="12"
                        fill="none"
                        stroke="#E2E8F0"
                        strokeWidth="1.5"
                      />
                      <line
                        x1="-6"
                        y1="0"
                        x2="6"
                        y2="0"
                        stroke="#E2E8F0"
                        strokeWidth="1.2"
                      />
                    </g>
                  )}

                  {node.type === 'hospital' && (
                    <g>
                      <polygon
                        points="0,-17 17,0 0,17 -17,0"
                        fill="#0F172A"
                        stroke={statusColor}
                        strokeWidth="2"
                      />
                      <path
                        d="M -5 0 L 5 0 M 0 -5 L 0 5"
                        stroke="#F8FAFC"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                      />
                    </g>
                  )}

                  {node.type === 'shelter' && (
                    <g>
                      <polygon
                        points="0,-16 16,13 -16,13"
                        fill="#0F172A"
                        stroke={statusColor}
                        strokeWidth="2"
                      />
                      <path
                        d="M -4 10 L 0 2 L 4 10"
                        fill="none"
                        stroke="#F8FAFC"
                        strokeWidth="1.6"
                      />
                    </g>
                  )}

                  {node.type === 'junction' && (
                    <g>
                      <circle
                        r="9"
                        fill="#0F172A"
                        stroke={statusColor}
                        strokeWidth="1.8"
                      />
                      <circle r="3" fill={statusColor} />
                    </g>
                  )}

                  {/* Readable high-contrast node label */}
                  <rect
                    x="-62"
                    y="19"
                    width="124"
                    height="20"
                    rx="3"
                    fill="#0B1120"
                    fillOpacity="0.88"
                    stroke={isSelected ? '#38BDF8' : '#1E293B'}
                    strokeWidth="1"
                  />
                  <text
                    x="0"
                    y="32"
                    textAnchor="middle"
                    fill="#F8FAFC"
                    className="font-sans text-[10px] font-medium"
                  >
                    {node.name.length > 20 ? `${node.name.slice(0, 19)}…` : node.name}
                  </text>
                </g>
              );
            })}

            {/* Live Moving Fleet Vehicle Markers */}
            {worldState.vehicles.map((vehicle) => {
              const isMoving =
                vehicle.status === 'en_route' || vehicle.status === 'rerouting';
              const isWaiting = vehicle.status === 'awaiting_approval';
              const badgeStroke = isWaiting
                ? '#A78BFA'
                : vehicle.status === 'rerouting'
                ? '#F59E0B'
                : isMoving
                ? '#38BDF8'
                : '#64748B';

              return (
                <g
                  key={vehicle.id}
                  transform={`translate(${vehicle.position.x}, ${vehicle.position.y - 22})`}
                  aria-label={`Vehicle ${vehicle.callsign}, status ${vehicle.status}, fuel ${vehicle.fuelPercent} percent`}
                >
                  <rect
                    x="-26"
                    y="-10"
                    width="52"
                    height="19"
                    rx="3"
                    fill="#020617"
                    stroke={badgeStroke}
                    strokeWidth="1.5"
                  />
                  <text
                    x="0"
                    y="3"
                    textAnchor="middle"
                    fill="#F8FAFC"
                    className="font-mono text-[10px] font-semibold"
                  >
                    {vehicle.callsign}
                  </text>
                </g>
              );
            })}
          </svg>

          {/* Selected Node Floating Inspector Panel */}
          {selectedNode && (
            <div
              role="region"
              aria-label={`Inspector for ${selectedNode.name}`}
              className="absolute right-4 bottom-4 left-4 z-10 rounded-lg border border-slate-700 bg-[#111827]/95 p-4 backdrop-blur-md sm:left-auto sm:w-80"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2">
                  {selectedNode.type === 'warehouse' && (
                    <Package className="h-4 w-4 text-sky-400" aria-hidden="true" />
                  )}
                  {selectedNode.type === 'hospital' && (
                    <Building2 className="h-4 w-4 text-red-400" aria-hidden="true" />
                  )}
                  {selectedNode.type === 'shelter' && (
                    <Tent className="h-4 w-4 text-amber-400" aria-hidden="true" />
                  )}
                  {selectedNode.type === 'junction' && (
                    <AlertTriangle className="h-4 w-4 text-slate-300" aria-hidden="true" />
                  )}
                  <div>
                    <h3 className="text-sm font-semibold text-[#F8FAFC]">
                      {selectedNode.name}
                    </h3>
                    <p className="font-mono text-xs text-slate-400 tabular-nums">
                      {selectedNode.code} · Elev {selectedNode.elevationMeters}m ·{' '}
                      {selectedNode.operationalStatus}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectNode(null)}
                  aria-label="Close node inspector"
                  className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {selectedNode.sosActive && selectedNode.sosMessage && (
                <div className="mt-3 flex items-start gap-2 rounded border border-red-500/40 bg-red-950/50 p-2.5 text-xs text-red-200">
                  <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" aria-hidden="true" />
                  <span>{selectedNode.sosMessage}</span>
                </div>
              )}

              {selectedNode.inventory && (
                <div className="mt-3 space-y-1.5 border-t border-slate-800 pt-2.5">
                  <p className="text-xs font-medium text-slate-300">Available Stock</p>
                  {selectedNode.inventory.map((item) => (
                    <div
                      key={item.category}
                      className="flex items-center justify-between text-xs"
                    >
                      <span className="text-slate-400">{item.label}</span>
                      <span
                        className={`font-mono font-medium tabular-nums ${
                          item.quantity === 0 ? 'text-red-400' : 'text-[#F8FAFC]'
                        }`}
                      >
                        {item.quantity} {item.unit}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {selectedNode.deficits && (
                <div className="mt-3 space-y-1.5 border-t border-slate-800 pt-2.5">
                  <p className="text-xs font-medium text-slate-300">Active Relief Deficits</p>
                  {selectedNode.deficits.map((def) => {
                    const remaining = Math.max(
                      0,
                      def.requiredQuantity - def.fulfilledQuantity
                    );
                    return (
                      <div
                        key={def.category}
                        className="flex items-center justify-between text-xs"
                      >
                        <span className="text-slate-400">
                          {SUPPLY_LABELS[def.category]}
                        </span>
                        <span
                          className={`font-mono font-medium tabular-nums ${
                            remaining > 0 ? 'text-amber-400' : 'text-emerald-400'
                          }`}
                        >
                          {remaining > 0 ? `Need ${remaining}` : 'Fulfilled'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Color-Blind Safe Legend Footer */}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-slate-800 bg-[#0F172A] px-5 py-2.5 text-xs text-slate-300">
          <span className="inline-flex items-center gap-2">
            <span className="inline-block h-3 w-3 border-2 border-emerald-400 bg-slate-950" aria-hidden="true" />
            <span>Supply Depot</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="inline-block h-2.5 w-2.5 rotate-45 border-2 border-red-400 bg-slate-950" aria-hidden="true" />
            <span>Hospital</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="inline-block h-0 w-0 border-r-[6px] border-b-[10px] border-l-[6px] border-r-transparent border-b-amber-400 border-l-transparent" aria-hidden="true" />
            <span>Shelter</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="inline-block h-0.5 w-5 bg-sky-400" aria-hidden="true" />
            <span>Safe Active Route</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="inline-block h-0.5 w-5 border-t-2 border-dashed border-amber-400" aria-hidden="true" />
            <span>Rerouted Detour</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="inline-block h-0.5 w-5 border-t-2 border-dashed border-red-500" aria-hidden="true" />
            <span>Blocked Corridor (X)</span>
          </span>
        </div>
      </section>
    );
  }
);

TacticalMap.displayName = 'TacticalMap';
