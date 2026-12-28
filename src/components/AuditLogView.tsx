import React, { useMemo, useState } from 'react';
import { FileText, Search, ShieldCheck } from 'lucide-react';
import type { AuditLogEntry } from '../../packages/shared/src/types';

interface AuditLogViewProps {
  auditLogs: AuditLogEntry[];
  onExportShiftPdf: () => Promise<void>;
}

export const AuditLogView: React.FC<AuditLogViewProps> = ({ auditLogs, onExportShiftPdf }) => {
  const [query, setQuery] = useState('');
  const [exporting, setExporting] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter(
      (entry) =>
        entry.targetId.toLowerCase().includes(q) ||
        entry.actorEmail.toLowerCase().includes(q) ||
        entry.action.toLowerCase().includes(q) ||
        entry.reason.toLowerCase().includes(q)
    );
  }, [auditLogs, query]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[#242E3B] bg-[#151B23] p-4">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-white">
              Immutable SCADA Command & Alarm Audit Trail ({auditLogs.length})
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            Append-only compliance ledger recording every setpoint write, equipment command, alarm
            acknowledgment, and engineering change.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter by actor, tag, action..."
              aria-label="Filter audit logs"
              className="w-56 rounded border border-[#2D3848] bg-[#0E1217] pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <button
            type="button"
            disabled={exporting}
            onClick={async () => {
              setExporting(true);
              try {
                await onExportShiftPdf();
              } finally {
                setExporting(false);
              }
            }}
            className="inline-flex items-center gap-1.5 rounded bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap"
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            {exporting ? 'Generating PDF...' : 'Export Shift PDF Report'}
          </button>
        </div>
      </div>

      <div className="rounded-lg border border-[#242E3B] bg-[#151B23] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#222C38] bg-[#11161D] text-slate-400">
              <tr>
                <th className="px-4 py-2.5 font-medium">Timestamp</th>
                <th className="px-4 py-2.5 font-medium">Operator / Role</th>
                <th className="px-4 py-2.5 font-medium">Action</th>
                <th className="px-4 py-2.5 font-medium">Target</th>
                <th className="px-4 py-2.5 font-medium">State Transition</th>
                <th className="px-4 py-2.5 font-medium">Shift Note / Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E2733]">
              {filtered.map((entry) => (
                <tr key={entry.id} className="hover:bg-[#1A222D]/60">
                  <td className="px-4 py-2.5 font-mono tabular-nums text-slate-400 whitespace-nowrap">
                    {new Date(entry.timestamp).toLocaleString([], {
                      month: 'short',
                      day: '2-digit',
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </td>
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    <div className="font-medium text-white">{entry.actorName}</div>
                    <div className="font-mono text-[11px] text-slate-400">
                      {entry.actorRole} · {entry.actorEmail}
                    </div>
                  </td>
                  <td className="px-4 py-2.5 font-mono text-blue-300 whitespace-nowrap">
                    {entry.action}
                  </td>
                  <td className="px-4 py-2.5 font-mono font-semibold text-white whitespace-nowrap">
                    {entry.targetId}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-slate-300">
                    <span className="text-slate-400">{entry.previousValue}</span>
                    <span className="mx-1.5 text-slate-600">→</span>
                    <span className="text-emerald-300">{entry.newValue}</span>
                  </td>
                  <td className="px-4 py-2.5 text-slate-300 max-w-xs">{entry.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
