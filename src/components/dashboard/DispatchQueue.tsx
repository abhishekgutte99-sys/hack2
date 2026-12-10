/**
 * @fileoverview Dispatch Manifest & Human-in-the-Loop Approval Queue.
 * Allows operators to inspect active routes, approve pending critical
 * allocations, override the source supply hub, or place orders on hold.
 */

import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Clock,
  Navigation,
  XCircle,
} from 'lucide-react';
import React, { useState } from 'react';
import { SUPPLY_LABELS, SUPPLY_UNITS } from '../../lib/networkData.ts';
import type { DispatchManifest, MapNode } from '../../types/logistics.ts';

interface DispatchQueueProps {
  readonly dispatches: readonly DispatchManifest[];
  readonly warehouses: readonly MapNode[];
  readonly highlightedDispatchId: string | null;
  readonly onHighlightDispatch: (id: string | null) => void;
  readonly onApproveDispatch: (dispatchId: string) => void;
  readonly onOverrideHub: (dispatchId: string, newHubId: string) => void;
  readonly onHoldDispatch: (dispatchId: string) => void;
}

const STATUS_META: Record<
  DispatchManifest['status'],
  { readonly label: string; readonly color: string }
> = {
  pending_approval: { label: 'Awaiting Approval', color: 'text-amber-300' },
  approved: { label: 'Approved', color: 'text-sky-300' },
  en_route: { label: 'En Route', color: 'text-sky-400' },
  rerouted: { label: 'Rerouted Bypass', color: 'text-amber-400' },
  delivered: { label: 'Delivered', color: 'text-emerald-400' },
  overridden: { label: 'Held / Overridden', color: 'text-slate-400' },
};

export const DispatchQueue: React.FC<DispatchQueueProps> = ({
  dispatches,
  warehouses,
  highlightedDispatchId,
  onHighlightDispatch,
  onApproveDispatch,
  onOverrideHub,
  onHoldDispatch,
}) => {
  const [overrideTargetId, setOverrideTargetId] = useState<string | null>(null);
  const [selectedHubId, setSelectedHubId] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'active'>('all');

  const filtered = dispatches.filter((d) => {
    if (statusFilter === 'pending') return d.status === 'pending_approval';
    if (statusFilter === 'active') {
      return d.status === 'en_route' || d.status === 'rerouted' || d.status === 'approved';
    }
    return true;
  });

  return (
    <section
      aria-label="Autonomous Dispatch Manifests and Approval Queue"
      className="overflow-hidden rounded-lg border border-slate-800 bg-[#111827]"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 px-5 py-3.5">
        <div>
          <h2 className="text-sm font-semibold text-[#F8FAFC]">
            Dispatch Manifests & Approval Queue
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Hover or focus any manifest to highlight its trajectory on the tactical grid.
          </p>
        </div>

        <div
          role="group"
          aria-label="Filter dispatch manifests"
          className="flex items-center gap-1 rounded-md border border-slate-800 bg-[#0B1120] p-0.5"
        >
          {(
            [
              { id: 'all', label: `All (${dispatches.length})` },
              {
                id: 'pending',
                label: `Pending (${dispatches.filter((d) => d.status === 'pending_approval').length})`,
              },
              {
                id: 'active',
                label: `En Route (${dispatches.filter((d) => d.status === 'en_route' || d.status === 'rerouted').length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              aria-pressed={statusFilter === tab.id}
              className={`rounded px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                statusFilter === tab.id
                  ? 'bg-slate-800 text-[#F8FAFC]'
                  : 'text-slate-400 hover:text-[#F8FAFC]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="px-5 py-10 text-center text-xs text-slate-400">
          No dispatches match this filter. Click &ldquo;Run Orchestration&rdquo; or trigger a crisis scenario to generate autonomous dispatch orders.
        </div>
      ) : (
        <div className="divide-y divide-slate-800">
          {filtered.map((dispatch) => {
            const statusInfo = STATUS_META[dispatch.status];
            const isHighlighted = highlightedDispatchId === dispatch.id;
            const isOverriding = overrideTargetId === dispatch.id;
            const eligibleAltHubs = warehouses.filter(
              (hub) =>
                hub.id !== dispatch.sourceNodeId &&
                (hub.inventory?.find((i) => i.category === dispatch.supplyCategory)
                  ?.quantity ?? 0) > 0
            );

            return (
              <article
                key={dispatch.id}
                onMouseEnter={() => onHighlightDispatch(dispatch.id)}
                onMouseLeave={() => onHighlightDispatch(null)}
                onFocus={() => onHighlightDispatch(dispatch.id)}
                className={`px-5 py-4 transition-colors ${
                  isHighlighted ? 'bg-[#162033]' : 'hover:bg-slate-900/50'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-semibold text-[#F8FAFC] tabular-nums">
                        {dispatch.id}
                      </span>
                      <span aria-hidden="true" className="text-slate-600">
                        ·
                      </span>
                      <span className={`font-semibold ${statusInfo.color}`}>
                        {statusInfo.label}
                      </span>
                      <span aria-hidden="true" className="text-slate-600">
                        ·
                      </span>
                      <span
                        className={`font-medium ${
                          dispatch.priority === 'critical'
                            ? 'text-red-400'
                            : dispatch.priority === 'high'
                            ? 'text-amber-400'
                            : 'text-slate-300'
                        }`}
                      >
                        {dispatch.priority.charAt(0).toUpperCase() +
                          dispatch.priority.slice(1)}{' '}
                        Priority
                      </span>
                    </div>

                    <h3 className="mt-1.5 text-sm font-semibold text-[#F8FAFC]">
                      {dispatch.sourceName} → {dispatch.destinationName}
                    </h3>

                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-slate-300 tabular-nums">
                      <span>{dispatch.vehicleCallsign}</span>
                      <span aria-hidden="true" className="text-slate-600">
                        ·
                      </span>
                      <span>
                        {dispatch.quantity} {SUPPLY_UNITS[dispatch.supplyCategory]}{' '}
                        {SUPPLY_LABELS[dispatch.supplyCategory]}
                      </span>
                      <span aria-hidden="true" className="text-slate-600">
                        ·
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Navigation className="h-3 w-3 text-sky-400" aria-hidden="true" />
                        {dispatch.distanceKm} km
                      </span>
                      <span aria-hidden="true" className="text-slate-600">
                        ·
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3 text-slate-400" aria-hidden="true" />
                        ETA {dispatch.etaMinutes} min
                      </span>
                    </div>

                    <p className="mt-2 text-xs leading-relaxed text-slate-400">
                      {dispatch.rationale}
                    </p>

                    {dispatch.blockedCorridorsAvoided.length > 0 && (
                      <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-amber-300">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          Avoided blocked corridors:{' '}
                          {dispatch.blockedCorridorsAvoided.join(', ')}
                        </span>
                      </p>
                    )}
                  </div>

                  {/* Operator Action Controls (HITL Approval / Hub Override) */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {dispatch.status === 'pending_approval' && (
                      <button
                        type="button"
                        onClick={() => onApproveDispatch(dispatch.id)}
                        aria-label={`Approve and launch dispatch ${dispatch.id}`}
                        className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500 px-3 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-emerald-400 whitespace-nowrap shrink-0"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Approve & Launch</span>
                      </button>
                    )}

                    {(dispatch.status === 'pending_approval' ||
                      dispatch.status === 'en_route' ||
                      dispatch.status === 'rerouted') &&
                      eligibleAltHubs.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            if (isOverriding) {
                              setOverrideTargetId(null);
                            } else {
                              setOverrideTargetId(dispatch.id);
                              setSelectedHubId(eligibleAltHubs[0].id);
                            }
                          }}
                          aria-expanded={isOverriding}
                          className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-slate-500 hover:text-white whitespace-nowrap shrink-0"
                        >
                          <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Override Hub</span>
                        </button>
                      )}

                    {dispatch.status === 'pending_approval' && (
                      <button
                        type="button"
                        onClick={() => onHoldDispatch(dispatch.id)}
                        aria-label={`Hold dispatch ${dispatch.id}`}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-transparent px-3 py-2 text-xs font-medium text-slate-400 transition-colors hover:border-red-500/50 hover:text-red-300 whitespace-nowrap shrink-0"
                      >
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Hold</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Inline Hub Override Drawer */}
                {isOverriding && (
                  <div className="mt-3 flex flex-wrap items-center gap-3 rounded-md border border-slate-700 bg-[#0B1120] p-3">
                    <label
                      htmlFor={`override-select-${dispatch.id}`}
                      className="text-xs font-medium text-slate-300"
                    >
                      Re-source from depot:
                    </label>
                    <select
                      id={`override-select-${dispatch.id}`}
                      value={selectedHubId}
                      onChange={(e) => setSelectedHubId(e.target.value)}
                      className="rounded border border-slate-700 bg-[#111827] px-2.5 py-1.5 text-xs text-[#F8FAFC]"
                    >
                      {eligibleAltHubs.map((hub) => {
                        const qty =
                          hub.inventory?.find(
                            (i) => i.category === dispatch.supplyCategory
                          )?.quantity ?? 0;
                        return (
                          <option key={hub.id} value={hub.id}>
                            {hub.name} ({qty} {SUPPLY_UNITS[dispatch.supplyCategory]} avail.)
                          </option>
                        );
                      })}
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        if (selectedHubId) {
                          onOverrideHub(dispatch.id, selectedHubId);
                        }
                        setOverrideTargetId(null);
                      }}
                      className="rounded bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400 whitespace-nowrap shrink-0"
                    >
                      Confirm Reroute
                    </button>
                    <button
                      type="button"
                      onClick={() => setOverrideTargetId(null)}
                      className="rounded px-2.5 py-1.5 text-xs text-slate-400 hover:text-white whitespace-nowrap shrink-0"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
