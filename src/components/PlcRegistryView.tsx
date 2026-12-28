import React, { useState } from 'react';
import { Plus, Lock, Power, Activity } from 'lucide-react';
import type { PlcDevice, ProtocolType } from '../../packages/shared/src/types';

interface PlcRegistryViewProps {
  plcs: PlcDevice[];
  tagCountsByPlc: Record<string, number>;
  canConfigure: boolean;
  onUpsertPlc: (payload: Partial<PlcDevice>) => Promise<void>;
}

const PROTOCOL_LABELS: Record<ProtocolType, string> = {
  MODBUS_TCP: 'Modbus TCP',
  OPC_UA: 'OPC-UA',
  MQTT_SPARKPLUG_B: 'MQTT Sparkplug B',
  HTTP_WEBHOOK: 'HTTP / Webhook Gateway',
};

export const PlcRegistryView: React.FC<PlcRegistryViewProps> = ({
  plcs,
  tagCountsByPlc,
  canConfigure,
  onUpsertPlc,
}) => {
  const [showAdd, setShowAdd] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [protocol, setProtocol] = useState<ProtocolType>('MODBUS_TCP');
  const [endpoint, setEndpoint] = useState('10.24.10.115:502');
  const [site, setSite] = useState('Houston Block 04');
  const [line, setLine] = useState('Line 1 · Aux Skid');
  const [pollMs, setPollMs] = useState('1000');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !name.trim() || !endpoint.trim()) return;
    await onUpsertPlc({
      code: code.trim().toUpperCase(),
      name: name.trim(),
      protocol,
      endpoint: endpoint.trim(),
      site: site.trim(),
      line: line.trim(),
      pollingIntervalMs: Math.max(100, Number(pollMs) || 1000),
    });
    setCode('');
    setName('');
    setShowAdd(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[#242E3B] bg-[#151B23] p-4">
        <div>
          <h2 className="text-sm font-semibold text-white">
            PLC / RTU Device & Protocol Gateway Registry ({plcs.length})
          </h2>
          <p className="text-xs text-slate-400">
            Manage Modbus TCP, OPC-UA, MQTT Sparkplug B, and HTTP/Webhook telemetry controllers
          </p>
        </div>
        <div className="flex items-center gap-3">
          {!canConfigure && (
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              Admin / Engineer only
            </span>
          )}
          <button
            type="button"
            disabled={!canConfigure}
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-40 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Register Controller
          </button>
        </div>
      </div>

      {showAdd && canConfigure && (
        <form
          onSubmit={handleAdd}
          className="rounded-lg border border-blue-500/40 bg-[#151B23] p-4 space-y-3 text-xs"
        >
          <h3 className="text-sm font-semibold text-white">Register New PLC / Protocol Gateway</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-slate-400 mb-1">Device Code</label>
              <input
                type="text"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="PLC-MOD-05"
                className="w-full rounded border border-[#2D3848] bg-[#0E1217] px-2.5 py-1.5 font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Controller Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Boiler Feedwater PLC"
                className="w-full rounded border border-[#2D3848] bg-[#0E1217] px-2.5 py-1.5 text-white"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Industrial Protocol</label>
              <select
                value={protocol}
                onChange={(e) => setProtocol(e.target.value as ProtocolType)}
                className="w-full rounded border border-[#2D3848] bg-[#0E1217] px-2.5 py-1.5 text-white"
              >
                <option value="MODBUS_TCP">Modbus TCP</option>
                <option value="OPC_UA">OPC-UA</option>
                <option value="MQTT_SPARKPLUG_B">MQTT Sparkplug B</option>
                <option value="HTTP_WEBHOOK">HTTP / Webhook Gateway</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-400 mb-1">IP / Endpoint URI</label>
              <input
                type="text"
                required
                value={endpoint}
                onChange={(e) => setEndpoint(e.target.value)}
                className="w-full rounded border border-[#2D3848] bg-[#0E1217] px-2.5 py-1.5 font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Site / Line Group</label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={site}
                  onChange={(e) => setSite(e.target.value)}
                  className="rounded border border-[#2D3848] bg-[#0E1217] px-2 py-1.5 text-white"
                />
                <input
                  type="text"
                  value={line}
                  onChange={(e) => setLine(e.target.value)}
                  className="rounded border border-[#2D3848] bg-[#0E1217] px-2 py-1.5 text-white"
                />
              </div>
            </div>
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <label className="block text-slate-400 mb-1">Poll Rate (ms)</label>
                <input
                  type="number"
                  min={100}
                  step={100}
                  value={pollMs}
                  onChange={(e) => setPollMs(e.target.value)}
                  className="w-full rounded border border-[#2D3848] bg-[#0E1217] px-2.5 py-1.5 font-mono text-white"
                />
              </div>
              <button
                type="submit"
                className="rounded bg-blue-600 px-4 py-1.5 font-semibold text-white hover:bg-blue-500"
              >
                Save PLC
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {plcs.map((plc) => {
          const statusColor =
            plc.status === 'ONLINE'
              ? 'text-emerald-400'
              : plc.status === 'FAULT'
                ? 'text-red-400'
                : 'text-amber-400';

          return (
            <div
              key={plc.id}
              className="rounded-lg border border-[#242E3B] bg-[#151B23] p-4 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                      <span className="font-mono font-semibold text-blue-400">{plc.code}</span>
                      <span aria-hidden="true">·</span>
                      <span>{PROTOCOL_LABELS[plc.protocol]}</span>
                      <span aria-hidden="true">·</span>
                      <span>{plc.firmwareVersion}</span>
                    </div>
                    <h3 className="mt-1 text-sm font-semibold text-white">{plc.name}</h3>
                  </div>

                  <span className={`font-mono text-xs font-semibold whitespace-nowrap ${statusColor}`}>
                    ● {plc.status}
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-y-2 gap-x-4 border-t border-[#222C38] pt-3 text-xs">
                  <div className="col-span-2">
                    <span className="text-slate-500">Endpoint: </span>
                    <span className="font-mono text-slate-200 break-all">{plc.endpoint}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Site / Line: </span>
                    <span className="text-slate-200">
                      {plc.site} / {plc.line}
                    </span>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <span className="text-slate-500">Poll: </span>
                    <span className="text-slate-200">{plc.pollingIntervalMs} ms</span>
                    <span className="text-slate-600 mx-1.5">|</span>
                    <span className="text-slate-500">RTT: </span>
                    <span className="text-slate-200">{plc.latencyMs} ms</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-[#222C38] pt-3 text-xs">
                <div className="flex items-center gap-2 text-slate-400 font-mono tabular-nums">
                  <Activity className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  <span>{tagCountsByPlc[plc.id] ?? 0} bound tags</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    HB{' '}
                    {new Date(plc.lastHeartbeatAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={!canConfigure}
                  onClick={() => onUpsertPlc({ id: plc.id, enabled: !plc.enabled })}
                  className="inline-flex items-center gap-1.5 rounded border border-[#2D3848] bg-[#0E1217] px-2.5 py-1 text-xs font-medium text-slate-300 hover:text-white disabled:opacity-40"
                >
                  <Power className="h-3 w-3" aria-hidden="true" />
                  {plc.enabled ? 'Disable Poll' : 'Enable Poll'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
