import React, { useEffect, useState } from 'react';
import { ShieldAlert, Tv, ArrowLeft } from 'lucide-react';
import { fetchPublicMimic, type PublicFacilityPayload } from '../lib/api';
import { HmiMimicCanvas } from './HmiMimicCanvas';

interface PublicFacilityMimicProps {
  facilityCode: string;
  onExitPublicView: () => void;
}

export const PublicFacilityMimic: React.FC<PublicFacilityMimicProps> = ({
  facilityCode,
  onExitPublicView,
}) => {
  const [data, setData] = useState<PublicFacilityPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const poll = async () => {
      try {
        const payload = await fetchPublicMimic(facilityCode);
        if (active) {
          setData(payload);
          setError(null);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load facility status.');
        }
      }
    };

    poll();
    const timer = setInterval(poll, 1500);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [facilityCode]);

  if (error) {
    return (
      <div className="min-h-screen bg-[#0E1217] text-[#E8EEF5] flex items-center justify-center p-6">
        <div className="max-w-md rounded-lg border border-red-500/40 bg-[#151B23] p-6 text-center space-y-3">
          <ShieldAlert className="h-8 w-8 text-red-400 mx-auto" />
          <h1 className="text-base font-semibold text-white">Facility Mimic Unavailable</h1>
          <p className="text-xs text-slate-400">{error}</p>
          <button
            type="button"
            onClick={onExitPublicView}
            className="rounded bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
          >
            Return to SCADA Workbench
          </button>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-[#0E1217] text-slate-400 flex items-center justify-center font-mono text-xs">
        Connecting to public facility mimic {facilityCode}...
      </div>
    );
  }

  const findTag = (name: string) => data.tags.find((t) => t.tagName === name);
  const onlinePlcs = data.plcs.filter((p) => p.status === 'ONLINE').length;

  return (
    <div className="min-h-screen bg-[#0E1217] text-[#E8EEF5] flex flex-col">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#242E3B] bg-[#131922] px-6 py-3.5">
        <div className="flex items-center gap-3">
          <Tv className="h-5 w-5 text-blue-400 shrink-0" aria-hidden="true" />
          <div>
            <h1 className="text-base font-bold text-white tracking-tight">
              {data.facilityCode} · {data.facilityName}
            </h1>
            <p className="text-xs text-slate-400">
              {data.site} · Public Read-Only Facility TV Display · Write Controls Disabled
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <span className="font-mono text-xs text-slate-400 tabular-nums">
            Updated {new Date(data.updatedAt).toLocaleTimeString()}
          </span>
          <button
            type="button"
            onClick={onExitPublicView}
            className="inline-flex items-center gap-1.5 rounded border border-[#2D3848] bg-[#1A222D] px-3 py-1.5 text-xs font-medium text-slate-200 hover:text-white whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Operator Login
          </button>
        </div>
      </header>

      <main className="flex-1 p-6 space-y-6 max-w-[1440px] w-full mx-auto">
        {/* Plant KPI Strip */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-px bg-[#242E3B] rounded-lg overflow-hidden border border-[#242E3B]">
          <div className="bg-[#151B23] p-4">
            <div className="text-xs text-slate-400">Reactor Core Temp</div>
            <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-white">
              {findTag('R201_TEMP')?.currentEng.toFixed(1) ?? '--'}
              <span className="ml-1 text-xs font-normal text-slate-400">°C</span>
            </div>
          </div>
          <div className="bg-[#151B23] p-4">
            <div className="text-xs text-slate-400">Feed Line Flow</div>
            <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-white">
              {findTag('FT101_FLOW')?.currentEng.toFixed(1) ?? '--'}
              <span className="ml-1 text-xs font-normal text-slate-400">m³/h</span>
            </div>
          </div>
          <div className="bg-[#151B23] p-4">
            <div className="text-xs text-slate-400">Active Power Draw</div>
            <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-white">
              {findTag('LINE1_KW')?.currentEng.toFixed(1) ?? '--'}
              <span className="ml-1 text-xs font-normal text-slate-400">kW</span>
            </div>
          </div>
          <div className="bg-[#151B23] p-4">
            <div className="text-xs text-slate-400">PLC Heartbeats</div>
            <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-400">
              {onlinePlcs}/{data.plcs.length}
              <span className="ml-1 text-xs font-normal text-slate-400">ONLINE</span>
            </div>
          </div>
          <div className="bg-[#151B23] p-4">
            <div className="text-xs text-slate-400">Active Alarms</div>
            <div
              className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
                data.activeAlarms.length > 0 ? 'text-amber-400' : 'text-emerald-400'
              }`}
            >
              {data.activeAlarms.length}
            </div>
          </div>
        </div>

        {/* Strict Read-Only SVG Mimic */}
        <HmiMimicCanvas
          tags={data.tags}
          alarms={data.activeAlarms}
          mimicNodes={data.mimicNodes}
          readOnly
          canWrite={false}
          canEditLayout={false}
        />

        {/* Active Alarm Status Feed (Read-Only) */}
        <div className="rounded-lg border border-[#242E3B] bg-[#151B23] p-4">
          <h2 className="text-xs font-semibold text-slate-300 mb-3">
            Active ISA-18.2 Facility Alarms (View Only)
          </h2>
          {data.activeAlarms.length === 0 ? (
            <p className="text-xs text-emerald-400 font-mono">
              All monitored process parameters within nominal operating limits.
            </p>
          ) : (
            <div className="divide-y divide-[#222C38]">
              {data.activeAlarms.map((alarm) => (
                <div
                  key={alarm.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-2 text-xs font-mono"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={
                        alarm.priority === 'CRITICAL' ? 'text-red-400 font-semibold' : 'text-amber-400'
                      }
                    >
                      [{alarm.priority} / {alarm.condition}]
                    </span>
                    <span className="text-white font-semibold">{alarm.tagName}</span>
                    <span className="font-sans text-slate-300">{alarm.message}</span>
                  </div>
                  <span className="tabular-nums text-slate-300">
                    {alarm.triggerValue} {alarm.unit} · {alarm.state}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
