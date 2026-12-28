import React from 'react';
import { AlertTriangle, CheckCircle2, ChevronRight } from 'lucide-react';
import type { AlarmEvent } from '../../packages/shared/src/types';

interface AlarmBannerProps {
  alarms: AlarmEvent[];
  canAcknowledge: boolean;
  onAcknowledge: (alarmId: string) => void;
  onOpenConsole: () => void;
}

export const AlarmBanner: React.FC<AlarmBannerProps> = ({
  alarms,
  canAcknowledge,
  onAcknowledge,
  onOpenConsole,
}) => {
  const unackAlarms = alarms.filter((a) => a.state === 'ACTIVE_UNACK');

  if (unackAlarms.length === 0) {
    return (
      <div
        role="status"
        className="flex flex-wrap items-center justify-between gap-4 border-b border-[#242E3B] bg-[#131922] px-6 py-2.5 text-xs text-slate-300"
      >
        <div className="flex items-center gap-2.5">
          <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" aria-hidden="true" />
          <span className="font-medium text-emerald-400">ISA-18.2 Alarm State Nominal</span>
          <span className="text-slate-500" aria-hidden="true">·</span>
          <span className="text-slate-400">0 unacknowledged alarms across active process units</span>
        </div>
        <button
          type="button"
          onClick={onOpenConsole}
          className="inline-flex items-center gap-1 text-xs font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0"
        >
          View Alarm Console
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    );
  }

  const top = unackAlarms[0];
  const isCritical = top.priority === 'CRITICAL';

  return (
    <div
      role="alert"
      data-testid="unack-alarm-banner"
      className={`flex flex-wrap items-center justify-between gap-4 border-b px-6 py-2.5 ${
        isCritical
          ? 'border-red-500/40 bg-red-950/55 text-red-100'
          : 'border-amber-500/40 bg-amber-950/50 text-amber-100'
      }`}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
        <AlertTriangle
          className={`h-4 w-4 shrink-0 ${isCritical ? 'text-red-400' : 'text-amber-400'}`}
          aria-hidden="true"
        />
        <span className="font-mono text-xs font-semibold tabular-nums whitespace-nowrap">
          {unackAlarms.length} UNACK
        </span>
        <span className="opacity-50" aria-hidden="true">·</span>
        <span className="font-mono text-xs font-semibold whitespace-nowrap">
          [{top.priority} / {top.condition}] {top.tagName}
        </span>
        <span className="text-xs truncate max-w-md">{top.message}</span>
        <span className="font-mono text-xs tabular-nums opacity-90 whitespace-nowrap">
          {top.triggerValue} {top.unit} (Lim {top.threshold} {top.unit})
        </span>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        {canAcknowledge ? (
          <button
            type="button"
            onClick={() => onAcknowledge(top.id)}
            className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 ${
              isCritical
                ? 'bg-red-600 hover:bg-red-500 text-white'
                : 'bg-amber-600 hover:bg-amber-500 text-white'
            }`}
          >
            Acknowledge {top.tagName}
          </button>
        ) : (
          <span className="text-xs text-slate-300 whitespace-nowrap">Read-only role</span>
        )}
        <button
          type="button"
          onClick={onOpenConsole}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-white/15 rounded hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
        >
          Alarm Console
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
