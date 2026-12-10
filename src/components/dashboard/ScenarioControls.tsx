/**
 * @fileoverview Scenario Simulator / Chaos Trigger Bar, Autonomous vs.
 * Human-in-the-Loop control mode switch, Engine Status indicator, and
 * Zod-validated Operator Directive input.
 */

import {
  AlertOctagon,
  CloudRainWind,
  HeartPulse,
  PackageX,
  RotateCcw,
  Send,
  ShieldCheck,
  UserCheck,
  Zap,
} from 'lucide-react';
import React, { useState } from 'react';
import { OperatorDirectiveSchema } from '../../lib/schemas.ts';
import type {
  ControlMode,
  EngineMode,
  ScenarioTriggerType,
} from '../../types/logistics.ts';

interface ScenarioControlsProps {
  readonly controlMode: ControlMode;
  readonly onChangeControlMode: (mode: ControlMode) => void;
  readonly engineMode: EngineMode;
  readonly modelUsed: string;
  readonly fallbackReason?: string;
  readonly lastLatencyMs: number | null;
  readonly isOrchestrating: boolean;
  readonly onTriggerScenario: (
    trigger: ScenarioTriggerType,
    directive?: string
  ) => void;
  readonly onResetScenario: () => void;
}

export const ScenarioControls: React.FC<ScenarioControlsProps> = ({
  controlMode,
  onChangeControlMode,
  engineMode,
  modelUsed,
  fallbackReason,
  lastLatencyMs,
  isOrchestrating,
  onTriggerScenario,
  onResetScenario,
}) => {
  const [directive, setDirective] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleDirectiveSubmit = (e: React.FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    const trimmed = directive.trim();
    if (!trimmed) {
      setValidationError('Enter an operational directive before submitting.');
      return;
    }

    const parsed = OperatorDirectiveSchema.safeParse(trimmed);
    if (!parsed.success) {
      setValidationError(
        parsed.error.issues[0]?.message ?? 'Directive rejected by input sanitizer.'
      );
      return;
    }

    setValidationError(null);
    onTriggerScenario('custom_directive', trimmed);
    setDirective('');
  };

  return (
    <section
      aria-label="Crisis Scenario Simulator and Control Mode"
      className="rounded-lg border border-slate-800 bg-[#111827]"
    >
      {/* Row 1: Control Mode Toggle + Engine Status */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-400">
              Dispatch Authority
            </span>
            <div
              role="group"
              aria-label="Autonomous versus Human-in-the-Loop control mode"
              className="inline-flex rounded-md border border-slate-700 bg-[#0B1120] p-0.5"
            >
              <button
                type="button"
                onClick={() => onChangeControlMode('autonomous')}
                aria-pressed={controlMode === 'autonomous'}
                className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  controlMode === 'autonomous'
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Autonomous</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeControlMode('human_in_the_loop')}
                aria-pressed={controlMode === 'human_in_the_loop'}
                className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  controlMode === 'human_in_the_loop'
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Human-in-the-Loop</span>
              </button>
            </div>
          </div>

          <p className="text-xs text-slate-400">
            {controlMode === 'autonomous'
              ? 'Agents execute verified dispatches immediately.'
              : 'Critical and rerouted orders require operator approval.'}
          </p>
        </div>

        {/* Transparent Engine Status Indicator (Gemini Live vs. Deterministic Fallback) */}
        <div
          role="status"
          aria-label={
            engineMode === 'gemini-live'
              ? `Live Gemini Multi-Agent Engine active using ${modelUsed}`
              : 'Deterministic fallback simulation engine active'
          }
          className="flex flex-wrap items-center gap-2 text-xs"
        >
          <ShieldCheck
            className={`h-4 w-4 shrink-0 ${
              engineMode === 'gemini-live' ? 'text-emerald-400' : 'text-amber-400'
            }`}
            aria-hidden="true"
          />
          <span
            className={`font-semibold ${
              engineMode === 'gemini-live' ? 'text-emerald-300' : 'text-amber-300'
            }`}
          >
            {engineMode === 'gemini-live'
              ? 'Gemini Live Engine'
              : 'Deterministic Fallback Mode'}
          </span>
          <span aria-hidden="true" className="text-slate-600">
            ·
          </span>
          <span className="font-mono text-slate-400 tabular-nums">
            {modelUsed}
            {lastLatencyMs !== null ? ` · ${lastLatencyMs} ms` : ''}
          </span>
          {engineMode === 'deterministic-fallback' && fallbackReason && (
            <span className="hidden text-slate-500 xl:inline">
              ({fallbackReason})
            </span>
          )}
        </div>
      </div>

      {/* Row 2: Chaos Triggers + Operator Directive Input */}
      <div className="grid grid-cols-1 gap-4 px-5 py-4 lg:grid-cols-12 lg:items-center">
        <div className="flex flex-wrap items-center gap-2 lg:col-span-7">
          <span className="mr-1 text-xs font-medium text-slate-400">
            Chaos Triggers:
          </span>

          <button
            type="button"
            disabled={isOrchestrating}
            onClick={() => onTriggerScenario('flash_flood_hwy44')}
            className="inline-flex items-center gap-1.5 rounded-md border border-red-500/40 bg-red-950/40 px-3 py-2 text-xs font-medium text-red-200 transition-colors hover:border-red-400 hover:bg-red-950/70 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <CloudRainWind className="h-3.5 w-3.5 text-red-400" aria-hidden="true" />
            <span>Flash Flood Hwy 44</span>
          </button>

          <button
            type="button"
            disabled={isOrchestrating}
            onClick={() => onTriggerScenario('warehouse_stockout')}
            className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-950/30 px-3 py-2 text-xs font-medium text-amber-200 transition-colors hover:border-amber-400 hover:bg-amber-950/60 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <PackageX className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
            <span>Warehouse Stockout</span>
          </button>

          <button
            type="button"
            disabled={isOrchestrating}
            onClick={() => onTriggerScenario('critical_hospital_sos')}
            className="inline-flex items-center gap-1.5 rounded-md border border-red-500/40 bg-red-950/40 px-3 py-2 text-xs font-medium text-red-200 transition-colors hover:border-red-400 hover:bg-red-950/70 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <HeartPulse className="h-3.5 w-3.5 text-red-400" aria-hidden="true" />
            <span>Critical Hospital SOS</span>
          </button>

          <button
            type="button"
            disabled={isOrchestrating}
            onClick={() => onTriggerScenario('bridge_collapse')}
            className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-950/30 px-3 py-2 text-xs font-medium text-amber-200 transition-colors hover:border-amber-400 hover:bg-amber-950/60 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <AlertOctagon className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
            <span>Bridge Collapse</span>
          </button>

          <button
            type="button"
            disabled={isOrchestrating}
            onClick={onResetScenario}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-300 transition-colors hover:border-slate-500 hover:text-white disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset Grid</span>
          </button>
        </div>

        {/* Custom Zod-Validated Operator Directive */}
        <form
          onSubmit={handleDirectiveSubmit}
          className="lg:col-span-5"
          noValidate
        >
          <div className="flex items-center gap-2">
            <label htmlFor="operator-directive" className="sr-only">
              Send operator crisis directive to Coordinator Agent
            </label>
            <input
              id="operator-directive"
              type="text"
              maxLength={280}
              value={directive}
              onChange={(e) => {
                setDirective(e.target.value);
                if (validationError) setValidationError(null);
              }}
              placeholder="Direct coordinator (e.g., Prioritize generators for St. Jude)"
              aria-invalid={Boolean(validationError)}
              aria-describedby={validationError ? 'directive-error' : undefined}
              className="w-full rounded-md border border-slate-700 bg-[#0B1120] px-3 py-2 text-xs text-[#F8FAFC] placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={isOrchestrating}
              className="inline-flex items-center gap-1.5 rounded-md border border-sky-500/50 bg-sky-500/15 px-3 py-2 text-xs font-semibold text-sky-300 transition-colors hover:bg-sky-500/25 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Send</span>
            </button>
          </div>
          {validationError && (
            <p
              id="directive-error"
              role="alert"
              className="mt-1.5 text-xs text-red-400"
            >
              {validationError}
            </p>
          )}
        </form>
      </div>
    </section>
  );
};
