/**
 * @fileoverview Single-row three-zone Top Navigation Bar following strict
 * WCAG 2.1 AA landmarks and keyboard operability.
 */

import { RefreshCw } from 'lucide-react';
import React from 'react';

export type ActiveRoute = 'command' | 'fleet' | 'dispatches' | 'diagnostics';

interface TopNavigationProps {
  readonly activeRoute: ActiveRoute;
  readonly onNavigate: (route: ActiveRoute) => void;
  readonly onRunOrchestration: () => void;
  readonly isOrchestrating: boolean;
  readonly pendingApprovalCount: number;
}

const NAV_ITEMS: ReadonlyArray<{
  readonly id: ActiveRoute;
  readonly label: string;
  readonly href: string;
}> = [
  { id: 'command', label: 'Command', href: '/' },
  { id: 'fleet', label: 'Fleet & Stock', href: '/fleet' },
  { id: 'dispatches', label: 'Dispatches', href: '/dispatches' },
  { id: 'diagnostics', label: 'Diagnostics', href: '/diagnostics' },
];

export const TopNavigation: React.FC<TopNavigationProps> = ({
  activeRoute,
  onNavigate,
  onRunOrchestration,
  isOrchestrating,
  pendingApprovalCount,
}) => {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-800 bg-[#0B1120]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-8 px-6">
        {/* Zone 1: Clean single-element wordmark */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('command');
          }}
          className="text-lg font-bold tracking-tight text-[#F8FAFC] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-400"
          aria-label="AegisRelief Home"
        >
          AegisRelief
        </a>

        {/* Zone 2: Clean single-line text navigation */}
        <nav
          aria-label="Primary navigation"
          className="flex items-center gap-6 overflow-x-auto"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeRoute === item.id;
            return (
              <a
                key={item.id}
                href={item.href}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(item.id);
                }}
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'text-[#F8FAFC]'
                    : 'text-slate-400 hover:text-[#F8FAFC]'
                }`}
              >
                <span>{item.label}</span>
                {item.id === 'dispatches' && pendingApprovalCount > 0 && (
                  <span
                    className="ml-1.5 font-mono text-xs font-semibold text-amber-400 tabular-nums"
                    aria-label={`${pendingApprovalCount} dispatches awaiting approval`}
                  >
                    ({pendingApprovalCount})
                  </span>
                )}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute right-0 bottom-0 left-0 h-0.5 bg-sky-400"
                  />
                )}
              </a>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action button */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onRunOrchestration}
            disabled={isOrchestrating}
            aria-busy={isOrchestrating}
            className="inline-flex items-center gap-2 rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isOrchestrating ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{isOrchestrating ? 'Orchestrating...' : 'Run Orchestration'}</span>
          </button>
        </div>
      </div>
    </header>
  );
};
