import React, { useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer,
} from 'recharts';
import { CheckCheck, Lock, AlertTriangle } from 'lucide-react';
import { computeAlarmFloodAnalytics } from '../../packages/shared/src/alarms';
import type { AlarmEvent, AlarmLifecycleState, AlarmRule } from '../../packages/shared/src/types';

interface AlarmConsoleViewProps {
  alarms: AlarmEvent[];
  alarmRules: AlarmRule[];
  canAcknowledge: boolean;
  canConfigureRules: boolean;
  onAcknowledge: (alarmId: string, note?: string) => Promise<void>;
  onAcknowledgeAll: (note?: string) => Promise<void>;
  onUpdateRule: (ruleId: string, patch: Partial<AlarmRule>) => Promise<void>;
}

export const AlarmConsoleView: React.FC<AlarmConsoleViewProps> = ({
  alarms,
  alarmRules,
  canAcknowledge,
  canConfigureRules,
  onAcknowledge,
  onAcknowledgeAll,
  onUpdateRule,
}) => {
  const [stateFilter, setStateFilter] = useState<'ALL' | AlarmLifecycleState>('ALL');
  const [ackNote, setAckNote] = useState('');
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [editThreshold, setEditThreshold] = useState('');
  const [editDeadband, setEditDeadband] = useState('');

  const analytics = useMemo(() => computeAlarmFloodAnalytics(alarms), [alarms]);

  const unackCount = alarms.filter((a) => a.state === 'ACTIVE_UNACK').length;
  const activeAckCount = alarms.filter((a) => a.state === 'ACTIVE_ACK').length;
  const clearedCount = alarms.filter((a) => a.state === 'CLEARED').length;

  const filteredAlarms = useMemo(() => {
    if (stateFilter === 'ALL') return alarms;
    return alarms.filter((a) => a.state === stateFilter);
  }, [alarms, stateFilter]);

  const priorityTextColor = (priority: AlarmEvent['priority']) => {
    switch (priority) {
      case 'CRITICAL':
        return 'text-red-400';
      case 'HIGH':
        return 'text-amber-400';
      case 'MEDIUM':
        return 'text-sky-400';
      default:
        return 'text-slate-400';
    }
  };

  const stateTextColor = (state: AlarmLifecycleState) => {
    switch (state) {
      case 'ACTIVE_UNACK':
        return 'text-red-400 font-semibold';
      case 'ACTIVE_ACK':
        return 'text-amber-300 font-medium';
      case 'CLEARED':
        return 'text-emerald-400';
    }
  };

  return (
    <div className="space-y-6">
      {/* Summary Strip — clean architectural dividers */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-[#242E3B] rounded-lg overflow-hidden border border-[#242E3B]">
        <div className="bg-[#151B23] p-4">
          <div className="text-xs text-slate-400">Active Unacknowledged</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-red-400">
            {unackCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">Requires operator action</div>
        </div>
        <div className="bg-[#151B23] p-4">
          <div className="text-xs text-slate-400">Active Acknowledged</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-amber-300">
            {activeAckCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">Condition still out of band</div>
        </div>
        <div className="bg-[#151B23] p-4">
          <div className="text-xs text-slate-400">Cleared (Shift Log)</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-400">
            {clearedCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">Returned within hysteresis</div>
        </div>
        <div className="bg-[#151B23] p-4">
          <div className="text-xs text-slate-400">ISA-18.2 Peak Rate (10m)</div>
          <div
            className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
              analytics.isCurrentlyFlooding ? 'text-red-400' : 'text-white'
            }`}
          >
            {analytics.peakPer10Min}
            <span className="ml-1.5 text-xs font-normal text-slate-400">/ 10 limit</span>
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {analytics.isCurrentlyFlooding ? 'Alarm flood threshold exceeded' : 'Within ISA-18.2 target'}
          </div>
        </div>
      </div>

      {/* Live Alarm Event Console */}
      <div className="rounded-lg border border-[#242E3B] bg-[#151B23]">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#222C38] px-4 py-3">
          <div className="flex items-center gap-1 rounded border border-[#2A3442] bg-[#0E1217] p-1">
            {(
              [
                ['ALL', `All (${alarms.length})`],
                ['ACTIVE_UNACK', `Unack (${unackCount})`],
                ['ACTIVE_ACK', `Acked (${activeAckCount})`],
                ['CLEARED', `Cleared (${clearedCount})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStateFilter(key)}
                className={`rounded px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  stateFilter === key
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={ackNote}
              onChange={(e) => setAckNote(e.target.value)}
              placeholder="Optional operator ack note..."
              aria-label="Operator acknowledgment note"
              className="rounded border border-[#2D3848] bg-[#0E1217] px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none w-56"
            />
            <button
              type="button"
              disabled={!canAcknowledge || unackCount === 0}
              onClick={() => onAcknowledgeAll(ackNote || undefined)}
              className="inline-flex items-center gap-1.5 rounded bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-40 transition-colors whitespace-nowrap"
            >
              <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Acknowledge All ({unackCount})
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#222C38] bg-[#11161D] text-slate-400">
              <tr>
                <th className="px-4 py-2.5 font-medium">State</th>
                <th className="px-4 py-2.5 font-medium">Priority / Cond</th>
                <th className="px-4 py-2.5 font-medium">Tag & Area</th>
                <th className="px-4 py-2.5 font-medium">Message</th>
                <th className="px-4 py-2.5 font-medium text-right">Value / Limit</th>
                <th className="px-4 py-2.5 font-medium">Activated</th>
                <th className="px-4 py-2.5 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E2733]">
              {filteredAlarms.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    No alarm events match the selected lifecycle state.
                  </td>
                </tr>
              ) : (
                filteredAlarms.map((alarm) => (
                  <tr key={alarm.id} className="hover:bg-[#1A222D]/60 transition-colors">
                    <td className={`px-4 py-2.5 font-mono whitespace-nowrap ${stateTextColor(alarm.state)}`}>
                      {alarm.state}
                    </td>
                    <td className={`px-4 py-2.5 font-mono whitespace-nowrap ${priorityTextColor(alarm.priority)}`}>
                      {alarm.priority} / {alarm.condition}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <div className="font-mono font-semibold text-white">{alarm.tagName}</div>
                      <div className="text-[11px] text-slate-400">{alarm.area}</div>
                    </td>
                    <td className="px-4 py-2.5 text-slate-200 max-w-xs">
                      <div>{alarm.message}</div>
                      {alarm.ackNote && (
                        <div className="mt-0.5 text-[11px] text-slate-400">
                          Ack by {alarm.acknowledgedBy}: {alarm.ackNote}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                      <span className="text-white font-semibold">
                        {alarm.triggerValue} {alarm.unit}
                      </span>
                      <div className="text-[11px] text-slate-500">
                        Lim {alarm.threshold} {alarm.unit}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 font-mono tabular-nums text-slate-400 whitespace-nowrap">
                      {new Date(alarm.activatedAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      {alarm.state === 'ACTIVE_UNACK' ? (
                        <button
                          type="button"
                          disabled={!canAcknowledge}
                          onClick={() => onAcknowledge(alarm.id, ackNote || undefined)}
                          className="rounded bg-amber-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-amber-500 disabled:opacity-40 transition-colors"
                        >
                          Acknowledge
                        </button>
                      ) : (
                        <span className="text-slate-500 font-mono">
                          {alarm.state === 'ACTIVE_ACK' ? 'Acknowledged' : 'Cleared'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Alarm Flood Analytics & Top Bad Actors */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-lg border border-[#242E3B] bg-[#151B23] p-4">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">
                ISA-18.2 Alarm Flood Rate (10-Minute Rolling Windows)
              </h3>
              <p className="text-xs text-slate-400">
                Red reference line marks ISA-18.2 alarm flood threshold (10 alarms per 10 minutes)
              </p>
            </div>
            {analytics.isCurrentlyFlooding && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-400">
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                Flood Active
              </span>
            )}
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.buckets} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#222C38" />
                <XAxis dataKey="bucketLabel" stroke="#64748B" fontSize={11} />
                <YAxis stroke="#64748B" fontSize={11} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0E1217',
                    borderColor: '#2D3848',
                    fontSize: '12px',
                    color: '#E8EEF5',
                  }}
                />
                <ReferenceLine y={10} stroke="#EF4444" strokeDasharray="4 4" />
                <Bar dataKey="critical" stackId="a" fill="#DC2626" name="Critical" />
                <Bar dataKey="high" stackId="a" fill="#D97706" name="High" />
                <Bar dataKey="medium" stackId="a" fill="#2563EB" name="Medium/Low" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-lg border border-[#242E3B] bg-[#151B23] p-4">
          <h3 className="text-sm font-semibold text-white">Top Bad Actor Tags</h3>
          <p className="text-xs text-slate-400 mb-4">
            Highest alarm frequency tags requiring deadband or PID tuning
          </p>
          <div className="divide-y divide-[#222C38]">
            {analytics.topBadActors.map((actor) => (
              <div key={actor.tagName} className="flex items-center justify-between py-2.5 text-xs">
                <div>
                  <div className="font-mono font-semibold text-white">{actor.tagName}</div>
                  <div className="text-slate-400">{actor.area}</div>
                </div>
                <div className="font-mono font-semibold tabular-nums text-amber-300">
                  {actor.count} events
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ISA-18.2 Alarm Threshold & Hysteresis Rules */}
      <div className="rounded-lg border border-[#242E3B] bg-[#151B23]">
        <div className="flex items-center justify-between border-b border-[#222C38] px-4 py-3">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Alarm Threshold & Deadband Hysteresis Rules ({alarmRules.length})
            </h3>
            <p className="text-xs text-slate-400">
              Deadband hysteresis prevents chattering across setpoints
            </p>
          </div>
          {!canConfigureRules && (
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              Locked for current role
            </span>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#222C38] bg-[#11161D] text-slate-400">
              <tr>
                <th className="px-4 py-2.5 font-medium">Tag</th>
                <th className="px-4 py-2.5 font-medium">Condition</th>
                <th className="px-4 py-2.5 font-medium">Priority</th>
                <th className="px-4 py-2.5 font-medium text-right">Threshold</th>
                <th className="px-4 py-2.5 font-medium text-right">Hysteresis DB</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium text-right">Configure</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E2733]">
              {alarmRules.map((rule) => {
                const isEditing = editingRuleId === rule.id;
                return (
                  <tr key={rule.id} className="hover:bg-[#1A222D]/60">
                    <td className="px-4 py-2.5 font-mono font-semibold text-white">
                      {rule.tagName}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-slate-300">{rule.condition}</td>
                    <td className={`px-4 py-2.5 font-mono ${priorityTextColor(rule.priority)}`}>
                      {rule.priority}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-white">
                      {isEditing ? (
                        <input
                          type="number"
                          step="0.5"
                          value={editThreshold}
                          onChange={(e) => setEditThreshold(e.target.value)}
                          className="w-20 rounded border border-blue-500 bg-[#0E1217] px-2 py-1 text-right font-mono text-xs text-white"
                        />
                      ) : (
                        `${rule.threshold} ${rule.unit}`
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-300">
                      {isEditing ? (
                        <input
                          type="number"
                          step="0.1"
                          value={editDeadband}
                          onChange={(e) => setEditDeadband(e.target.value)}
                          className="w-20 rounded border border-blue-500 bg-[#0E1217] px-2 py-1 text-right font-mono text-xs text-white"
                        />
                      ) : (
                        `${rule.deadband} ${rule.unit}`
                      )}
                    </td>
                    <td className="px-4 py-2.5 font-mono">
                      <span className={rule.enabled ? 'text-emerald-400' : 'text-slate-500'}>
                        {rule.enabled ? 'ENABLED' : 'SHELVED'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      {canConfigureRules ? (
                        isEditing ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                await onUpdateRule(rule.id, {
                                  threshold: Number(editThreshold),
                                  deadband: Number(editDeadband),
                                });
                                setEditingRuleId(null);
                              }}
                              className="rounded bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-500"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingRuleId(null)}
                              className="text-slate-400 hover:text-white"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingRuleId(rule.id);
                              setEditThreshold(String(rule.threshold));
                              setEditDeadband(String(rule.deadband));
                            }}
                            className="text-blue-400 hover:text-blue-300 font-medium"
                          >
                            Edit Limits
                          </button>
                        )
                      ) : (
                        <span className="text-slate-500">Locked</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
