import React from 'react';
import { Play, Pause, Flame, Droplets, AlertOctagon, Wrench, CheckCircle } from 'lucide-react';
import type { SimulatorScenario, SimulatorState } from '../../packages/shared/src/types';

interface SimulatorPanelProps {
  simulator: SimulatorState;
  canControl: boolean;
  onUpdate: (patch: {
    running?: boolean;
    speedMultiplier?: number;
    activeScenario?: SimulatorScenario;
  }) => void;
}

const SCENARIOS: Array<{
  id: SimulatorScenario;
  label: string;
  shortDesc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'NOMINAL',
    label: 'Nominal Operation',
    shortDesc: 'Balanced steady-state flow & thermal loop',
    icon: CheckCircle,
  },
  {
    id: 'TANK_FILL_SURGE',
    label: 'Tank Fill Surge',
    shortDesc: 'High inlet flow pushing TK-101 toward HI-HI',
    icon: Droplets,
  },
  {
    id: 'PUMP_CAVITATION',
    label: 'Pump Cavitation',
    shortDesc: 'P-101 fault trip, low pressure & vibration spike',
    icon: AlertOctagon,
  },
  {
    id: 'REACTOR_OVERHEAT',
    label: 'Reactor Overheat',
    shortDesc: 'Exothermic spike above R-201 HI-HI 205 °C',
    icon: Flame,
  },
  {
    id: 'VALVE_STUCK_CLOSED',
    label: 'Valve Stuck Closed',
    shortDesc: 'XV-301 jam causing discharge back-pressure',
    icon: Wrench,
  },
];

export const SimulatorPanel: React.FC<SimulatorPanelProps> = ({
  simulator,
  canControl,
  onUpdate,
}) => {
  return (
    <section
      aria-label="Live PLC Process Simulator"
      className="rounded-lg border border-[#242E3B] bg-[#151B23] p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#222C38] pb-3">
        <div>
          <h3 className="text-sm font-semibold text-white">Live PLC Process Simulator</h3>
          <p className="text-xs text-slate-400">
            Inject real-time plant disturbances to test ISA-18.2 alarms, deadband scaling, and
            operator response without hardware.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="font-mono text-xs text-slate-400 tabular-nums mr-2">
            Scan Tick #{simulator.tickCount}
          </span>
          <button
            type="button"
            disabled={!canControl}
            onClick={() => onUpdate({ running: !simulator.running })}
            className="inline-flex items-center gap-1.5 rounded border border-[#2F3B4B] bg-[#1C242F] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#242E3D] disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
          >
            {simulator.running ? (
              <>
                <Pause className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                Pause Scan
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                Resume Scan
              </>
            )}
          </button>

          <div className="flex items-center rounded border border-[#2F3B4B] bg-[#0E1217] p-0.5">
            {[1, 2].map((speed) => (
              <button
                key={speed}
                type="button"
                disabled={!canControl}
                onClick={() => onUpdate({ speedMultiplier: speed })}
                className={`px-2.5 py-1 text-xs font-mono font-medium rounded transition-colors ${
                  simulator.speedMultiplier === speed
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {speed}x
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
        {SCENARIOS.map((sc) => {
          const Icon = sc.icon;
          const active = simulator.activeScenario === sc.id;
          const isFaultScenario = sc.id !== 'NOMINAL';
          return (
            <button
              key={sc.id}
              type="button"
              disabled={!canControl}
              onClick={() => onUpdate({ activeScenario: sc.id, running: true })}
              className={`flex flex-col items-start rounded border p-3 text-left transition-colors disabled:opacity-50 ${
                active
                  ? isFaultScenario
                    ? 'border-amber-500/70 bg-amber-950/30 text-white'
                    : 'border-blue-500/70 bg-blue-950/30 text-white'
                  : 'border-[#242E3B] bg-[#0E1217] text-slate-300 hover:border-[#3A485B] hover:bg-[#141A22]'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="text-xs font-semibold whitespace-nowrap">{sc.label}</span>
                <Icon
                  className={`h-3.5 w-3.5 shrink-0 ${
                    active
                      ? isFaultScenario
                        ? 'text-amber-400'
                        : 'text-blue-400'
                      : 'text-slate-500'
                  }`}
                />
              </div>
              <span className="mt-1 text-[11px] leading-snug text-slate-400">{sc.shortDesc}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
};
