import React, { useEffect, useMemo, useState } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { Download, RefreshCw } from 'lucide-react';
import { fetchHistorianSamples } from '../lib/api';
import type { HistorianSample, IndustrialTag } from '../../packages/shared/src/types';

interface HistorianViewProps {
  tags: IndustrialTag[];
  onExportCsv: (tagIds: string[], hours: number) => Promise<void>;
}

const SERIES_COLORS = ['#3B82F6', '#F59E0B', '#22C55E', '#EF4444', '#A855F7'];

export const HistorianView: React.FC<HistorianViewProps> = ({ tags, onExportCsv }) => {
  const analogTags = useMemo(
    () => tags.filter((t) => t.dataType === 'ANALOG_IN' || t.dataType === 'ANALOG_OUT'),
    [tags]
  );

  const [selectedTags, setSelectedTags] = useState<string[]>([
    'R201_TEMP',
    'TK101_LVL',
    'PT101_PRESS',
  ]);
  const [hours, setHours] = useState<number>(24);
  const [samples, setSamples] = useState<HistorianSample[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [exporting, setExporting] = useState<boolean>(false);

  const loadData = async (tagList: string[], windowHours: number) => {
    setLoading(true);
    try {
      const rows = await fetchHistorianSamples(tagList, windowHours);
      setSamples(rows);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData(selectedTags, hours);
  }, [selectedTags, hours]);

  const toggleTag = (tagName: string) => {
    setSelectedTags((prev) => {
      if (prev.includes(tagName)) {
        return prev.length > 1 ? prev.filter((t) => t !== tagName) : prev;
      }
      if (prev.length >= 5) return [...prev.slice(1), tagName];
      return [...prev, tagName];
    });
  };

  // Merge time-series into Recharts-friendly bucketed rows
  const chartData = useMemo(() => {
    const byTs = new Map<string, Record<string, string | number>>();
    for (const s of samples) {
      const key = s.timestamp.slice(0, 16); // minute bucket for crisp multi-series alignment
      const existing = byTs.get(key) ?? {
        time: new Date(s.timestamp).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        }),
        ts: s.timestamp,
      };
      existing[s.tagName] = s.engValue;
      byTs.set(key, existing);
    }
    return Array.from(byTs.values()).sort((a, b) => String(a.ts).localeCompare(String(b.ts)));
  }, [samples]);

  const statsByTag = useMemo(() => {
    return selectedTags.map((tagName) => {
      const vals = samples.filter((s) => s.tagName === tagName).map((s) => s.engValue);
      const tagMeta = analogTags.find((t) => t.tagName === tagName);
      if (vals.length === 0) {
        return { tagName, unit: tagMeta?.unit ?? '', min: 0, max: 0, avg: 0, count: 0 };
      }
      const min = Math.min(...vals);
      const max = Math.max(...vals);
      const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
      return {
        tagName,
        unit: tagMeta?.unit ?? '',
        min,
        max,
        avg,
        count: vals.length,
      };
    });
  }, [samples, selectedTags, analogTags]);

  return (
    <div className="space-y-5">
      {/* Query Bar */}
      <div className="rounded-lg border border-[#242E3B] bg-[#151B23] p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-white">
              High-Resolution Tag Historian & Trend Query
            </h2>
            <p className="text-xs text-slate-400">
              Deadband-compressed 24-hour time-series archive with live sub-second sample appends
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center rounded border border-[#2A3442] bg-[#0E1217] p-0.5">
              {[1, 6, 24].map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => setHours(h)}
                  className={`rounded px-3 py-1 font-mono text-xs font-medium transition-colors ${
                    hours === h ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {h}H
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => loadData(selectedTags, hours)}
              className="inline-flex items-center gap-1.5 rounded border border-[#2D3848] bg-[#1C242F] px-3 py-1.5 text-xs font-medium text-slate-200 hover:text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Refresh
            </button>

            <button
              type="button"
              disabled={exporting}
              onClick={async () => {
                setExporting(true);
                try {
                  await onExportCsv(selectedTags, hours);
                } finally {
                  setExporting(false);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {exporting ? 'Exporting...' : 'Export CSV'}
            </button>
          </div>
        </div>

        {/* Multi-Tag Selector Buttons */}
        <div className="flex flex-wrap items-center gap-2 border-t border-[#222C38] pt-3">
          <span className="text-xs text-slate-400 mr-1">Compare Tags (max 5):</span>
          {analogTags.map((tag) => {
            const activeIdx = selectedTags.indexOf(tag.tagName);
            const active = activeIdx !== -1;
            return (
              <button
                key={tag.id}
                type="button"
                onClick={() => toggleTag(tag.tagName)}
                className={`rounded border px-2.5 py-1 font-mono text-xs transition-colors whitespace-nowrap ${
                  active
                    ? 'border-blue-500 bg-blue-950/50 text-white font-semibold'
                    : 'border-[#2A3442] bg-[#0E1217] text-slate-400 hover:text-white'
                }`}
              >
                {tag.tagName} ({tag.unit})
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Recharts Time-Series Canvas */}
      <div className="rounded-lg border border-[#242E3B] bg-[#151B23] p-4">
        <div className="h-80 w-full">
          {loading ? (
            <div className="flex h-full items-center justify-center text-xs text-slate-400 font-mono">
              Querying historian time-series archive...
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#222C38" />
                <XAxis dataKey="time" stroke="#64748B" fontSize={11} minTickGap={36} />
                <YAxis stroke="#64748B" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0E1217',
                    borderColor: '#2D3848',
                    fontSize: '12px',
                    fontFamily: 'JetBrains Mono, monospace',
                    color: '#E8EEF5',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px', fontFamily: 'JetBrains Mono, monospace' }} />
                {selectedTags.map((tagName, idx) => (
                  <Line
                    key={tagName}
                    type="monotone"
                    dataKey={tagName}
                    stroke={SERIES_COLORS[idx % SERIES_COLORS.length]}
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Statistical Summary Table */}
      <div className="rounded-lg border border-[#242E3B] bg-[#151B23] overflow-hidden">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#222C38] bg-[#11161D] text-slate-400">
            <tr>
              <th className="px-4 py-2.5 font-medium">Tag Name</th>
              <th className="px-4 py-2.5 font-medium text-right">Samples</th>
              <th className="px-4 py-2.5 font-medium text-right">Min</th>
              <th className="px-4 py-2.5 font-medium text-right">Average</th>
              <th className="px-4 py-2.5 font-medium text-right">Max</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1E2733] font-mono tabular-nums">
            {statsByTag.map((st, idx) => (
              <tr key={st.tagName}>
                <td className="px-4 py-2.5 font-semibold text-white">
                  <span
                    className="inline-block h-2 w-2 rounded-full mr-2"
                    style={{ backgroundColor: SERIES_COLORS[idx % SERIES_COLORS.length] }}
                    aria-hidden="true"
                  />
                  {st.tagName}
                </td>
                <td className="px-4 py-2.5 text-right text-slate-300">{st.count}</td>
                <td className="px-4 py-2.5 text-right text-slate-300">
                  {st.min.toFixed(2)} {st.unit}
                </td>
                <td className="px-4 py-2.5 text-right text-white font-semibold">
                  {st.avg.toFixed(2)} {st.unit}
                </td>
                <td className="px-4 py-2.5 text-right text-slate-300">
                  {st.max.toFixed(2)} {st.unit}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
