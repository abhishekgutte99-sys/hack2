/**
 * @fileoverview High-density accessible tables for Regional Supply Hubs,
 * Hospital/Shelter Deficits, and Active Fleet Telemetry.
 */

import { Search } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { SUPPLY_LABELS } from '../../lib/networkData.ts';
import type { CrisisWorldState } from '../../types/logistics.ts';

interface FleetInventoryViewProps {
  readonly worldState: CrisisWorldState;
}

export const FleetInventoryView: React.FC<FleetInventoryViewProps> = ({
  worldState,
}) => {
  const [query, setQuery] = useState('');

  const normalizedQuery = query.trim().toLowerCase();

  const warehouses = useMemo(
    () =>
      worldState.nodes.filter(
        (n) =>
          n.type === 'warehouse' &&
          (!normalizedQuery ||
            n.name.toLowerCase().includes(normalizedQuery) ||
            n.code.toLowerCase().includes(normalizedQuery))
      ),
    [worldState.nodes, normalizedQuery]
  );

  const demandNodes = useMemo(
    () =>
      worldState.nodes.filter(
        (n) =>
          (n.type === 'hospital' || n.type === 'shelter') &&
          (!normalizedQuery ||
            n.name.toLowerCase().includes(normalizedQuery) ||
            n.code.toLowerCase().includes(normalizedQuery))
      ),
    [worldState.nodes, normalizedQuery]
  );

  const vehicles = useMemo(
    () =>
      worldState.vehicles.filter(
        (v) =>
          !normalizedQuery ||
          v.callsign.toLowerCase().includes(normalizedQuery) ||
          v.vehicleType.toLowerCase().includes(normalizedQuery)
      ),
    [worldState.vehicles, normalizedQuery]
  );

  const nodeNameById = useMemo(
    () => new Map(worldState.nodes.map((n) => [n.id, n.name])),
    [worldState.nodes]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#F8FAFC]">
            Regional Inventory & Fleet Telemetry
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Live stock counts, cold-chain expiry windows, facility deficits, and vehicle range readiness.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500"
            aria-hidden="true"
          />
          <label htmlFor="fleet-stock-search" className="sr-only">
            Filter warehouses, facilities, or vehicles
          </label>
          <input
            id="fleet-stock-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter depots, hospitals, or vehicles..."
            className="w-full rounded-md border border-slate-800 bg-[#111827] py-2 pr-3 pl-9 text-xs text-[#F8FAFC] placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
          />
        </div>
      </div>

      {/* Supply Hubs Table */}
      <section
        aria-label="Regional Supply Depots Inventory"
        className="overflow-hidden rounded-lg border border-slate-800 bg-[#111827]"
      >
        <div className="border-b border-slate-800 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-[#F8FAFC]">
            Regional Supply Hubs ({warehouses.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 bg-[#0F172A] text-slate-400">
              <tr>
                <th className="px-5 py-3 font-medium">Depot</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 text-right font-medium">Medical Kits</th>
                <th className="px-4 py-3 text-right font-medium">Potable Water</th>
                <th className="px-4 py-3 text-right font-medium">Food Rations</th>
                <th className="px-4 py-3 text-right font-medium">Generators</th>
                <th className="px-5 py-3 text-right font-medium">Min Expiry</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {warehouses.map((hub) => {
                const byCat = new Map(
                  (hub.inventory ?? []).map((i) => [i.category, i])
                );
                const minExpiry = Math.min(
                  ...(hub.inventory ?? []).map((i) => i.expiryHours)
                );
                return (
                  <tr key={hub.id} className="hover:bg-slate-900/50">
                    <td className="px-5 py-3.5 font-medium text-[#F8FAFC]">
                      {hub.name}{' '}
                      <span className="ml-1 font-mono text-slate-500">
                        {hub.code}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={
                          hub.operationalStatus === 'depleted'
                            ? 'font-semibold text-red-400'
                            : 'text-emerald-400'
                        }
                      >
                        {hub.operationalStatus === 'depleted'
                          ? 'Depleted'
                          : 'Operational'}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums">
                      <span
                        className={
                          (byCat.get('medical_kits')?.quantity ?? 0) === 0
                            ? 'font-semibold text-red-400'
                            : 'text-[#F8FAFC]'
                        }
                      >
                        {byCat.get('medical_kits')?.quantity ?? 0}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums">
                      <span
                        className={
                          (byCat.get('potable_water')?.quantity ?? 0) === 0
                            ? 'font-semibold text-red-400'
                            : 'text-[#F8FAFC]'
                        }
                      >
                        {byCat.get('potable_water')?.quantity ?? 0}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-[#F8FAFC] tabular-nums">
                      {byCat.get('food_rations')?.quantity ?? 0}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-[#F8FAFC] tabular-nums">
                      {byCat.get('generators')?.quantity ?? 0}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-amber-300 tabular-nums">
                      {Number.isFinite(minExpiry) ? `${minExpiry}h` : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Active Fleet Telemetry */}
      <section
        aria-label="Active Fleet Telemetry"
        className="overflow-hidden rounded-lg border border-slate-800 bg-[#111827]"
      >
        <div className="border-b border-slate-800 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-[#F8FAFC]">
            Response Fleet Readiness ({vehicles.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 bg-[#0F172A] text-slate-400">
              <tr>
                <th className="px-5 py-3 font-medium">Callsign</th>
                <th className="px-4 py-3 font-medium">Class</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Current Hub / Leg</th>
                <th className="px-4 py-3 text-right font-medium">Fuel</th>
                <th className="px-4 py-3 text-right font-medium">Est. Range</th>
                <th className="px-5 py-3 text-right font-medium">Payload Cap</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {vehicles.map((veh) => {
                const remainingKm = Math.round(
                  (veh.fuelPercent / 100) * veh.maxRangeKm
                );
                return (
                  <tr key={veh.id} className="hover:bg-slate-900/50">
                    <td className="px-5 py-3.5 font-mono font-semibold text-[#F8FAFC]">
                      {veh.callsign}
                    </td>
                    <td className="px-4 py-3.5 text-slate-300">
                      {veh.vehicleType.replaceAll('_', ' ')}
                      {veh.highClearance ? ' (6x6 Flood-Capable)' : ''}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={
                          veh.status === 'rerouting'
                            ? 'font-medium text-amber-400'
                            : veh.status === 'en_route'
                            ? 'font-medium text-sky-400'
                            : veh.status === 'awaiting_approval'
                            ? 'font-medium text-violet-300'
                            : 'text-emerald-400'
                        }
                      >
                        {veh.status.replaceAll('_', ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-slate-300">
                      {nodeNameById.get(veh.currentNodeId) ?? veh.currentNodeId}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-[#F8FAFC] tabular-nums">
                      {veh.fuelPercent}%
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-slate-300 tabular-nums">
                      {remainingKm} km
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-[#F8FAFC] tabular-nums">
                      {veh.payloadCapacityUnits} units
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Hospitals & Relief Shelters Deficits */}
      <section
        aria-label="Hospitals and Relief Shelter Demand"
        className="overflow-hidden rounded-lg border border-slate-800 bg-[#111827]"
      >
        <div className="border-b border-slate-800 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-[#F8FAFC]">
            Hospitals & Relief Shelters Demand ({demandNodes.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 bg-[#0F172A] text-slate-400">
              <tr>
                <th className="px-5 py-3 font-medium">Facility</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 text-right font-medium">People Served</th>
                <th className="px-4 py-3 font-medium">Active Deficits</th>
                <th className="px-5 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {demandNodes.map((node) => (
                <tr key={node.id} className="hover:bg-slate-900/50">
                  <td className="px-5 py-3.5 font-medium text-[#F8FAFC]">
                    {node.name}{' '}
                    <span className="ml-1 font-mono text-slate-500">
                      {node.code}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 capitalize text-slate-300">
                    {node.type}
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono text-slate-300 tabular-nums">
                    {node.populationAffected ?? '—'}
                  </td>
                  <td className="px-4 py-3.5 text-slate-300">
                    {(node.deficits ?? [])
                      .map((d) => {
                        const rem = Math.max(0, d.requiredQuantity - d.fulfilledQuantity);
                        return `${SUPPLY_LABELS[d.category]}: ${rem > 0 ? `${rem} needed` : 'Fulfilled'}`;
                      })
                      .join(' · ')}
                  </td>
                  <td className="px-5 py-3.5">
                    <span
                      className={
                        node.sosActive || node.operationalStatus === 'critical'
                          ? 'font-semibold text-red-400'
                          : node.operationalStatus === 'strained'
                          ? 'text-amber-400'
                          : 'text-emerald-400'
                      }
                    >
                      {node.sosActive ? 'CRITICAL SOS' : node.operationalStatus}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
