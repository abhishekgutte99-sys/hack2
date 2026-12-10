/**
 * @fileoverview Live Multi-Agent Collaboration Terminal.
 * Displays real-time inter-agent handoffs, tool calls, conflict resolutions,
 * and operator overrides with WCAG 2.1 AA aria-live announcements.
 */

import {
  ArrowRight,
  CloudLightning,
  Cpu,
  PackageSearch,
  Route,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import type { AgentLogEntry, AgentRole } from '../../types/logistics.ts';

interface AgentTerminalProps {
  readonly logs: readonly AgentLogEntry[];
}

const AGENT_META: Record<
  AgentRole,
  {
    readonly label: string;
    readonly textColor: string;
    readonly Icon: React.FC<{ className?: string }>;
  }
> = {
  coordinator: {
    label: 'Coordinator',
    textColor: 'text-sky-400',
    Icon: Cpu,
  },
  weather: {
    label: 'Weather & Hazard',
    textColor: 'text-amber-400',
    Icon: CloudLightning,
  },
  inventory: {
    label: 'Inventory',
    textColor: 'text-emerald-400',
    Icon: PackageSearch,
  },
  routing: {
    label: 'Route Optimizer',
    textColor: 'text-violet-400',
    Icon: Route,
  },
};

const ACTION_LABELS: Record<AgentLogEntry['actionType'], string> = {
  assessment: 'Assessment',
  tool_call: 'Tool Call',
  handoff: 'Handoff',
  conflict_resolution: 'Conflict Resolved',
  dispatch: 'Dispatch',
  operator_override: 'Operator Override',
};

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '--:--:--';
  return date.toLocaleTimeString('en-US', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export const AgentTerminal: React.FC<AgentTerminalProps> = ({ logs }) => {
  const [filter, setFilter] = useState<'all' | AgentRole>('all');

  const filteredLogs = useMemo(
    () => (filter === 'all' ? logs : logs.filter((entry) => entry.agent === filter)),
    [logs, filter]
  );

  return (
    <section
      aria-label="Live Multi-Agent Collaboration Terminal"
      className="flex h-full flex-col overflow-hidden rounded-lg border border-slate-800 bg-[#111827]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-[#F8FAFC]">
            Multi-Agent Collaboration Feed
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Real-time inter-agent handoffs, tool calls, and conflict resolutions
          </p>
        </div>

        {/* Interactive filter controls */}
        <div
          role="group"
          aria-label="Filter logs by agent"
          className="flex items-center gap-1 rounded-md border border-slate-800 bg-[#0B1120] p-0.5"
        >
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'coordinator', label: 'Coord' },
              { id: 'weather', label: 'Weather' },
              { id: 'inventory', label: 'Stock' },
              { id: 'routing', label: 'Route' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              aria-pressed={filter === tab.id}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                filter === tab.id
                  ? 'bg-slate-800 text-[#F8FAFC]'
                  : 'text-slate-400 hover:text-[#F8FAFC]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* WCAG aria-live region announcing new autonomous dispatches and handoffs */}
      <div
        role="log"
        aria-live="polite"
        aria-relevant="additions text"
        className="tactical-scroll max-h-[470px] flex-1 divide-y divide-slate-800/80 overflow-y-auto"
      >
        {filteredLogs.length === 0 ? (
          <div className="px-5 py-12 text-center text-xs text-slate-400">
            No agent activity recorded for this filter yet. Trigger a scenario or run orchestration to observe agent handoffs.
          </div>
        ) : (
          filteredLogs.map((entry) => {
            const meta = AGENT_META[entry.agent];
            const AgentIcon = meta.Icon;
            const targetMeta = entry.targetAgent
              ? AGENT_META[entry.targetAgent]
              : null;

            return (
              <article key={entry.id} className="px-4 py-3 transition-colors hover:bg-slate-900/60">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5">
                    <AgentIcon
                      className={`h-3.5 w-3.5 shrink-0 ${meta.textColor}`}
                      aria-hidden="true"
                    />
                    <span className={`font-semibold ${meta.textColor}`}>
                      {meta.label}
                    </span>
                    {targetMeta && (
                      <>
                        <ArrowRight
                          className="h-3 w-3 text-slate-500"
                          aria-hidden="true"
                        />
                        <span className={`font-medium ${targetMeta.textColor}`}>
                          {targetMeta.label}
                        </span>
                      </>
                    )}
                    <span aria-hidden="true" className="text-slate-600">
                      ·
                    </span>
                    <span className="text-slate-400">
                      {ACTION_LABELS[entry.actionType]}
                    </span>
                  </div>
                  <time
                    dateTime={entry.timestamp}
                    className="font-mono text-[11px] text-slate-500 tabular-nums"
                  >
                    {formatTime(entry.timestamp)}
                  </time>
                </div>

                <p className="mt-1.5 text-xs font-medium leading-relaxed text-[#F8FAFC]">
                  {entry.summary}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  {entry.detail}
                </p>
              </article>
            );
          })
        )}
      </div>
    </section>
  );
};
