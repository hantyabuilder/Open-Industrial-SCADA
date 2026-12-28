import React, { useState } from 'react';
import { Sliders, Move, Eye, Lock } from 'lucide-react';
import type { AlarmEvent, IndustrialTag, MimicNode } from '../../packages/shared/src/types';

interface HmiMimicCanvasProps {
  tags: Array<
    Pick<
      IndustrialTag,
      'id' | 'tagName' | 'description' | 'unit' | 'currentEng' | 'engMin' | 'engMax' | 'decimals'
    > & { permission?: IndustrialTag['permission'] }
  >;
  alarms: AlarmEvent[];
  mimicNodes: MimicNode[];
  readOnly?: boolean;
  canWrite?: boolean;
  canEditLayout?: boolean;
  onSelectControlTag?: (tagName: string, equipmentLabel: string) => void;
  onMoveNode?: (nodeId: string, x: number, y: number) => void;
}

function getTag(
  tags: HmiMimicCanvasProps['tags'],
  name: string
): HmiMimicCanvasProps['tags'][number] | undefined {
  return tags.find((t) => t.tagName === name);
}

function formatVal(tag: HmiMimicCanvasProps['tags'][number] | undefined, fallback = '--'): string {
  if (!tag) return fallback;
  return tag.currentEng.toFixed(tag.decimals);
}

function RadialGaugeSvg({
  cx,
  cy,
  label,
  value,
  unit,
  max,
  warnAt,
  critAt,
}: {
  cx: number;
  cy: number;
  label: string;
  value: number;
  unit: string;
  max: number;
  warnAt: number;
  critAt: number;
}) {
  const pct = Math.max(0, Math.min(1, value / max));
  const angleDeg = -130 + pct * 260;
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  const r = 24;
  const nx = cx + Math.cos(rad) * (r - 5);
  const ny = cy + Math.sin(rad) * (r - 5);

  const color =
    value >= critAt ? '#EF4444' : value >= warnAt ? '#F59E0B' : '#38BDF8';

  return (
    <g>
      <circle cx={cx} cy={cy} r={r + 5} fill="#0F141B" stroke="#2D3949" strokeWidth="1.5" />
      <circle cx={cx} cy={cy} r={r} fill="#141B24" stroke="#232E3C" strokeWidth="1" />
      {/* Scale arc */}
      <path
        d={`M ${cx - 18} ${cy + 14} A 22 22 0 1 1 ${cx + 18} ${cy + 14}`}
        fill="none"
        stroke="#2C3847"
        strokeWidth="3"
        strokeLinecap="round"
      />
      {/* Needle */}
      <line x1={cx} y1={cy} x2={nx} y2={ny} stroke={color} strokeWidth="2.2" strokeLinecap="round" />
      <circle cx={cx} cy={cy} r="3" fill="#CBD5E1" />
      <text
        x={cx}
        y={cy + 16}
        textAnchor="middle"
        fill="#E8EEF5"
        fontSize="9.5"
        fontFamily="JetBrains Mono, monospace"
        fontWeight="600"
      >
        {value.toFixed(1)}
      </text>
      <text
        x={cx}
        y={cy + 41}
        textAnchor="middle"
        fill="#94A3B8"
        fontSize="9"
        fontFamily="IBM Plex Sans, sans-serif"
      >
        {label} ({unit})
      </text>
    </g>
  );
}

export const HmiMimicCanvas: React.FC<HmiMimicCanvasProps> = ({
  tags,
  alarms,
  mimicNodes,
  readOnly = false,
  canWrite = false,
  canEditLayout = false,
  onSelectControlTag,
  onMoveNode,
}) => {
  const [builderMode, setBuilderMode] = useState(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [showTagIds, setShowTagIds] = useState(true);
  const [showAlarmLimits, setShowAlarmLimits] = useState(true);

  const tk101Lvl = getTag(tags, 'TK101_LVL');
  const tk101Temp = getTag(tags, 'TK101_TEMP');
  const xv101 = getTag(tags, 'XV101_CMD');
  const p101Run = getTag(tags, 'P101_RUN');
  const p101Fault = getTag(tags, 'P101_FAULT');
  const p101Rpm = getTag(tags, 'P101_RPM');
  const pt101 = getTag(tags, 'PT101_PRESS');
  const ft101 = getTag(tags, 'FT101_FLOW');

  const r201Temp = getTag(tags, 'R201_TEMP');
  const r201TempSp = getTag(tags, 'R201_TEMP_SP');
  const r201Press = getTag(tags, 'R201_PRESS');
  const r201Lvl = getTag(tags, 'R201_LVL');
  const cv201 = getTag(tags, 'CV201_POS');
  const m201Rpm = getTag(tags, 'M201_RPM');
  const r201Estop = getTag(tags, 'R201_ESTOP');

  const p202Run = getTag(tags, 'P202_RUN');
  const p202Fault = getTag(tags, 'P202_FAULT');
  const ft202 = getTag(tags, 'FT202_FLOW');
  const tk301Lvl = getTag(tags, 'TK301_LVL');
  const xv301 = getTag(tags, 'XV301_CMD');
  const pt301 = getTag(tags, 'PT301_PRESS');

  const isXv101Open = (xv101?.currentEng ?? 0) >= 1;
  const isP101Running = (p101Run?.currentEng ?? 0) >= 1;
  const isP101Fault = (p101Fault?.currentEng ?? 0) >= 1;
  const isP202Running = (p202Run?.currentEng ?? 0) >= 1;
  const isP202Fault = (p202Fault?.currentEng ?? 0) >= 1;
  const isXv301Open = (xv301?.currentEng ?? 0) >= 1;
  const isR201Overheat = (r201Temp?.currentEng ?? 0) >= 185 || (r201Estop?.currentEng ?? 0) >= 1;

  const hasActiveAlarm = (tagName: string) =>
    alarms.some((a) => a.tagName === tagName && a.state !== 'CLEARED');

  const nodePos = (id: string, defX: number, defY: number) => {
    const found = mimicNodes.find((n) => n.id === id);
    return found ? { x: found.x, y: found.y } : { x: defX, y: defY };
  };

  const posXv101 = nodePos('node-xv101', 72, 120);
  const posTk101 = nodePos('node-tk101', 190, 130);
  const posP101 = nodePos('node-p101', 345, 280);
  const posR201 = nodePos('node-r201', 530, 115);
  const posCv201 = nodePos('node-cv201', 530, 355);
  const posP202 = nodePos('node-p202', 725, 280);
  const posTk301 = nodePos('node-tk301', 865, 130);
  const posXv301 = nodePos('node-xv301', 1015, 280);

  const equipmentColor = (running: boolean, fault: boolean) => {
    if (fault) return { fill: '#451217', stroke: '#EF4444', text: '#FCA5A5', label: 'FAULT' };
    if (running) return { fill: '#0E2E1D', stroke: '#22C55E', text: '#86EFAC', label: 'RUN' };
    return { fill: '#1E2530', stroke: '#64748B', text: '#94A3B8', label: 'STOP' };
  };

  const valveColor = (open: boolean, fault = false) => {
    if (fault) return { fill: '#451217', stroke: '#EF4444', label: 'FAULT' };
    if (open) return { fill: '#0E2E1D', stroke: '#22C55E', label: 'OPEN' };
    return { fill: '#1E2530', stroke: '#64748B', label: 'CLOSED' };
  };

  const p101Style = equipmentColor(isP101Running, isP101Fault);
  const p202Style = equipmentColor(isP202Running, isP202Fault);
  const xv101Style = valveColor(isXv101Open);
  const xv301Style = valveColor(isXv301Open, hasActiveAlarm('PT301_PRESS'));

  const tk101Pct = Math.max(0, Math.min(100, tk101Lvl?.currentEng ?? 0));
  const r201Pct = Math.max(0, Math.min(100, r201Lvl?.currentEng ?? 0));
  const tk301Pct = Math.max(0, Math.min(100, tk301Lvl?.currentEng ?? 0));

  const triggerControl = (tagName: string, equipmentLabel: string) => {
    if (readOnly || !canWrite || !onSelectControlTag) return;
    if (builderMode) return;
    onSelectControlTag(tagName, equipmentLabel);
  };

  const nudgeSelected = (dx: number, dy: number) => {
    if (!selectedNodeId || !onMoveNode) return;
    const node = mimicNodes.find((n) => n.id === selectedNodeId);
    if (!node) return;
    onMoveNode(node.id, node.x + dx, node.y + dy);
  };

  return (
    <div className="rounded-lg border border-[#242E3B] bg-[#151B23]">
      {/* Canvas Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#222C38] px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-white">
            Process Mimic · Hydro-Thermal Synthesis Line 1
          </h2>
          <p className="text-xs text-slate-400">
            {readOnly
              ? 'Public read-only plant overview display · All write controls locked'
              : 'Click any pump, valve, or reactor control below for safe two-step PLC commands'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Legend — clean unboxed text with minimal swatches */}
          <div className="hidden xl:flex items-center gap-4 mr-3 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" aria-hidden="true" />
              Running / Open
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-red-500" aria-hidden="true" />
              Fault / Critical
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-slate-500" aria-hidden="true" />
              Stopped / Closed
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShowTagIds((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              showTagIds
                ? 'border-blue-500/50 bg-blue-950/40 text-blue-300'
                : 'border-[#2A3442] bg-[#0E1217] text-slate-400 hover:text-white'
            }`}
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            Tag IDs
          </button>

          <button
            type="button"
            onClick={() => setShowAlarmLimits((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              showAlarmLimits
                ? 'border-blue-500/50 bg-blue-950/40 text-blue-300'
                : 'border-[#2A3442] bg-[#0E1217] text-slate-400 hover:text-white'
            }`}
          >
            <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
            HI/LO Marks
          </button>

          {!readOnly && (
            <button
              type="button"
              disabled={!canEditLayout}
              onClick={() => {
                setBuilderMode((v) => !v);
                setSelectedNodeId(null);
              }}
              title={
                canEditLayout
                  ? 'Toggle SVG Mimic Diagram Layout Builder'
                  : 'Layout builder requires Admin or Automation Engineer role'
              }
              className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 ${
                builderMode
                  ? 'border-amber-500 bg-amber-600/20 text-amber-300'
                  : 'border-[#2A3442] bg-[#0E1217] text-slate-300 hover:text-white'
              }`}
            >
              {canEditLayout ? (
                <Move className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {builderMode ? 'Exit Builder' : 'Mimic Builder'}
            </button>
          )}
        </div>
      </div>

      {/* Mimic Builder Position Controls */}
      {builderMode && canEditLayout && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-500/30 bg-amber-950/20 px-4 py-2 text-xs">
          <div className="flex items-center gap-2 text-amber-200">
            <Move className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              Builder Mode Active:{' '}
              {selectedNodeId
                ? `Selected ${mimicNodes.find((n) => n.id === selectedNodeId)?.label}`
                : 'Click an equipment symbol on the canvas to reposition it on the P&ID grid.'}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!selectedNodeId}
              onClick={() => nudgeSelected(-16, 0)}
              className="rounded border border-amber-500/40 px-2 py-1 font-mono text-amber-200 hover:bg-amber-900/40 disabled:opacity-40"
            >
              X -16
            </button>
            <button
              type="button"
              disabled={!selectedNodeId}
              onClick={() => nudgeSelected(16, 0)}
              className="rounded border border-amber-500/40 px-2 py-1 font-mono text-amber-200 hover:bg-amber-900/40 disabled:opacity-40"
            >
              X +16
            </button>
            <button
              type="button"
              disabled={!selectedNodeId}
              onClick={() => nudgeSelected(0, -12)}
              className="rounded border border-amber-500/40 px-2 py-1 font-mono text-amber-200 hover:bg-amber-900/40 disabled:opacity-40"
            >
              Y -12
            </button>
            <button
              type="button"
              disabled={!selectedNodeId}
              onClick={() => nudgeSelected(0, 12)}
              className="rounded border border-amber-500/40 px-2 py-1 font-mono text-amber-200 hover:bg-amber-900/40 disabled:opacity-40"
            >
              Y +12
            </button>
          </div>
        </div>
      )}

      {/* Main Interactive Plant SVG Canvas */}
      <div className="overflow-x-auto bg-[#0D1117] p-3">
        <svg
          viewBox="0 0 1120 455"
          className="w-full min-w-[820px] h-auto select-none"
          role="img"
          aria-label="Interactive Industrial Plant Process Mimic Diagram"
          data-testid="hmi-mimic-svg"
        >
          <defs>
            <pattern id="scada-grid" width="24" height="24" patternUnits="userSpaceOnUse">
              <path
                d="M 24 0 L 0 0 0 24"
                fill="none"
                stroke="#18202B"
                strokeWidth="0.75"
              />
            </pattern>
            <linearGradient id="tank-fluid" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2563EB" stopOpacity="0.82" />
              <stop offset="100%" stopColor="#1E3A8A" stopOpacity="0.95" />
            </linearGradient>
            <linearGradient id="reactor-fluid" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={isR201Overheat ? '#DC2626' : '#0284C7'} stopOpacity="0.85" />
              <stop offset="100%" stopColor={isR201Overheat ? '#7F1D1D' : '#0C4A6E'} stopOpacity="0.95" />
            </linearGradient>
          </defs>

          {/* Engineering Grid Backdrop */}
          <rect x="0" y="0" width="1120" height="455" fill="url(#scada-grid)" />

          {/* Area Section Dividers */}
          <text x="20" y="24" fill="#64748B" fontSize="10" fontWeight="600" letterSpacing="0.06em">
            AREA 100 · FEED PREPARATION
          </text>
          <line x1="418" y1="12" x2="418" y2="440" stroke="#1E293B" strokeDasharray="4 4" />
          <text x="434" y="24" fill="#64748B" fontSize="10" fontWeight="600" letterSpacing="0.06em">
            AREA 200 · HYDRO-THERMAL SYNTHESIS REACTOR
          </text>
          <line x1="795" y1="12" x2="795" y2="440" stroke="#1E293B" strokeDasharray="4 4" />
          <text x="812" y="24" fill="#64748B" fontSize="10" fontWeight="600" letterSpacing="0.06em">
            AREA 300 · PRODUCT DISPATCH
          </text>

          {/* === PROCESS PIPING NETWORK === */}
          {/* Feed Supply -> XV-101 -> TK-101 Side Inlet Nozzle */}
          <path
            d={`M 18 ${posXv101.y} L ${posXv101.x + 52} ${posXv101.y} L ${posXv101.x + 52} ${posTk101.y + 26} L ${posTk101.x} ${posTk101.y + 26}`}
            fill="none"
            stroke="#334155"
            strokeWidth="8"
            strokeLinejoin="round"
          />
          {isXv101Open && (
            <path
              d={`M 18 ${posXv101.y} L ${posXv101.x + 52} ${posXv101.y} L ${posXv101.x + 52} ${posTk101.y + 26} L ${posTk101.x} ${posTk101.y + 26}`}
              fill="none"
              stroke="#38BDF8"
              strokeWidth="2.5"
              className="pipe-flow-active"
            />
          )}

          {/* TK-101 Bottom -> P-101 -> R-201 Inlet */}
          <path
            d={`M ${posTk101.x + 48} ${posTk101.y + 150} L ${posTk101.x + 48} ${posP101.y} L ${posP101.x} ${posP101.y} L ${posP101.x + 95} ${posP101.y} L ${posP101.x + 95} ${posR201.y + 38} L ${posR201.x} ${posR201.y + 38}`}
            fill="none"
            stroke="#334155"
            strokeWidth="8"
            strokeLinejoin="round"
          />
          {isP101Running && !isP101Fault && (
            <path
              d={`M ${posTk101.x + 48} ${posTk101.y + 150} L ${posTk101.x + 48} ${posP101.y} L ${posP101.x} ${posP101.y} L ${posP101.x + 95} ${posP101.y} L ${posP101.x + 95} ${posR201.y + 38} L ${posR201.x} ${posR201.y + 38}`}
              fill="none"
              stroke="#38BDF8"
              strokeWidth="2.5"
              className="pipe-flow-active"
            />
          )}

          {/* R-201 Cooling Jacket Loop -> CV-201 */}
          <path
            d={`M ${posR201.x + 30} ${posR201.y + 175} L ${posR201.x + 30} ${posCv201.y} L ${posCv201.x + 70} ${posCv201.y} L ${posCv201.x + 70} ${posR201.y + 175}`}
            fill="none"
            stroke="#2B394A"
            strokeWidth="6"
            strokeLinejoin="round"
          />
          {(cv201?.currentEng ?? 0) > 5 && (
            <path
              d={`M ${posR201.x + 30} ${posR201.y + 175} L ${posR201.x + 30} ${posCv201.y} L ${posCv201.x + 70} ${posCv201.y} L ${posCv201.x + 70} ${posR201.y + 175}`}
              fill="none"
              stroke="#06B6D4"
              strokeWidth="2"
              className="pipe-flow-active"
            />
          )}

          {/* R-201 Outlet -> P-202 -> TK-301 */}
          <path
            d={`M ${posR201.x + 120} ${posR201.y + 130} L ${posR201.x + 155} ${posR201.y + 130} L ${posR201.x + 155} ${posP202.y} L ${posP202.x} ${posP202.y} L ${posTk301.x + 25} ${posP202.y} L ${posTk301.x + 25} ${posTk301.y + 150}`}
            fill="none"
            stroke="#334155"
            strokeWidth="8"
            strokeLinejoin="round"
          />
          {isP202Running && !isP202Fault && (
            <path
              d={`M ${posR201.x + 120} ${posR201.y + 130} L ${posR201.x + 155} ${posR201.y + 130} L ${posR201.x + 155} ${posP202.y} L ${posP202.x} ${posP202.y} L ${posTk301.x + 25} ${posP202.y} L ${posTk301.x + 25} ${posTk301.y + 150}`}
              fill="none"
              stroke="#22C55E"
              strokeWidth="2.5"
              className="pipe-flow-active"
            />
          )}

          {/* TK-301 -> XV-301 -> Dispatch Header */}
          <path
            d={`M ${posTk301.x + 72} ${posTk301.y + 150} L ${posTk301.x + 72} ${posXv301.y} L 1102 ${posXv301.y}`}
            fill="none"
            stroke="#334155"
            strokeWidth="8"
            strokeLinejoin="round"
          />
          {isXv301Open && isP202Running && (
            <path
              d={`M ${posTk301.x + 72} ${posTk301.y + 150} L ${posTk301.x + 72} ${posXv301.y} L 1102 ${posXv301.y}`}
              fill="none"
              stroke="#22C55E"
              strokeWidth="2.5"
              className="pipe-flow-active"
            />
          )}

          {/* === EQUIPMENT 1: INLET VALVE XV-101 === */}
          <g
            transform={`translate(${posXv101.x}, ${posXv101.y})`}
            role={readOnly ? undefined : 'button'}
            tabIndex={readOnly ? undefined : 0}
            aria-label={`Control Inlet Valve XV-101 (${xv101Style.label})`}
            onClick={() =>
              builderMode
                ? setSelectedNodeId('node-xv101')
                : triggerControl('XV101_CMD', 'Feed Inlet Valve XV-101')
            }
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                triggerControl('XV101_CMD', 'Feed Inlet Valve XV-101');
              }
            }}
            className={readOnly ? '' : 'cursor-pointer'}
          >
            <polygon
              points="-18,-12 0,0 -18,12"
              fill={xv101Style.fill}
              stroke={selectedNodeId === 'node-xv101' ? '#F59E0B' : xv101Style.stroke}
              strokeWidth="2"
            />
            <polygon
              points="18,-12 0,0 18,12"
              fill={xv101Style.fill}
              stroke={selectedNodeId === 'node-xv101' ? '#F59E0B' : xv101Style.stroke}
              strokeWidth="2"
            />
            <line x1="0" y1="0" x2="0" y2="-18" stroke={xv101Style.stroke} strokeWidth="2" />
            <rect
              x="-10"
              y="-26"
              width="20"
              height="9"
              rx="2"
              fill={xv101Style.fill}
              stroke={xv101Style.stroke}
              strokeWidth="1.5"
            />
            <text x="0" y="-33" textAnchor="middle" fill="#E2E8F0" fontSize="10.5" fontWeight="600">
              XV-101
            </text>
            <text
              x="0"
              y="26"
              textAnchor="middle"
              fill={isXv101Open ? '#86EFAC' : '#94A3B8'}
              fontSize="9.5"
              fontFamily="JetBrains Mono, monospace"
              fontWeight="600"
            >
              {xv101Style.label}
            </text>
          </g>

          {/* === EQUIPMENT 2: FEED TANK TK-101 === */}
          <g
            transform={`translate(${posTk101.x}, ${posTk101.y})`}
            onClick={() => builderMode && setSelectedNodeId('node-tk101')}
            className={builderMode ? 'cursor-move' : ''}
          >
            {/* Cylindrical vessel outline */}
            <rect
              x="0"
              y="0"
              width="98"
              height="150"
              rx="14"
              fill="#141B24"
              stroke={
                selectedNodeId === 'node-tk101'
                  ? '#F59E0B'
                  : hasActiveAlarm('TK101_LVL')
                    ? '#EF4444'
                    : '#475569'
              }
              strokeWidth="2"
            />
            {/* Dynamic Liquid Fill */}
            <clipPath id="tk101-clip">
              <rect x="3" y="3" width="92" height="144" rx="11" />
            </clipPath>
            <rect
              x="3"
              y={147 - (144 * tk101Pct) / 100}
              width="92"
              height={(144 * tk101Pct) / 100}
              fill="url(#tank-fluid)"
              clipPath="url(#tk101-clip)"
            />
            {/* Alarm Threshold Marks */}
            {showAlarmLimits && (
              <>
                <line
                  x1="4"
                  y1={147 - 144 * 0.92}
                  x2="94"
                  y2={147 - 144 * 0.92}
                  stroke="#EF4444"
                  strokeWidth="1"
                  strokeDasharray="3 2"
                />
                <line
                  x1="4"
                  y1={147 - 144 * 0.84}
                  x2="94"
                  y2={147 - 144 * 0.84}
                  stroke="#F59E0B"
                  strokeWidth="1"
                  strokeDasharray="3 2"
                />
              </>
            )}
            {/* Readout Box */}
            <rect x="11" y="52" width="76" height="44" rx="4" fill="#0B0F14" fillOpacity="0.88" stroke="#2D3949" />
            <text x="49" y="69" textAnchor="middle" fill="#FFFFFF" fontSize="13" fontFamily="JetBrains Mono, monospace" fontWeight="700">
              {formatVal(tk101Lvl)}%
            </text>
            <text x="49" y="86" textAnchor="middle" fill="#94A3B8" fontSize="10" fontFamily="JetBrains Mono, monospace">
              {formatVal(tk101Temp)} °C
            </text>
            <text x="49" y="-10" textAnchor="middle" fill="#E8EEF5" fontSize="11.5" fontWeight="600">
              TK-101 Feed Tank
            </text>
            {showTagIds && (
              <text x="49" y="166" textAnchor="middle" fill="#64748B" fontSize="9" fontFamily="JetBrains Mono, monospace">
                TK101_LVL · 40001
              </text>
            )}
          </g>

          {/* === EQUIPMENT 3: FEED PUMP P-101 === */}
          <g
            transform={`translate(${posP101.x}, ${posP101.y})`}
            role={readOnly ? undefined : 'button'}
            tabIndex={readOnly ? undefined : 0}
            aria-label={`Control Feed Transfer Pump P-101 (${p101Style.label})`}
            onClick={() =>
              builderMode
                ? setSelectedNodeId('node-p101')
                : triggerControl('P101_RUN', 'Feed Transfer Pump P-101')
            }
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                triggerControl('P101_RUN', 'Feed Transfer Pump P-101');
              }
            }}
            className={readOnly ? '' : 'cursor-pointer'}
          >
            <circle
              cx="0"
              cy="0"
              r="24"
              fill={p101Style.fill}
              stroke={selectedNodeId === 'node-p101' ? '#F59E0B' : p101Style.stroke}
              strokeWidth="2.5"
            />
            <polygon points="-7,-10 12,0 -7,10" fill={p101Style.stroke} />
            <text x="0" y="-32" textAnchor="middle" fill="#E8EEF5" fontSize="11" fontWeight="600">
              P-101 Pump
            </text>
            <text
              x="0"
              y="39"
              textAnchor="middle"
              fill={p101Style.text}
              fontSize="10"
              fontFamily="JetBrains Mono, monospace"
              fontWeight="700"
            >
              {p101Style.label} · {formatVal(p101Rpm)} RPM
            </text>
            <text
              x="0"
              y="53"
              textAnchor="middle"
              fill="#94A3B8"
              fontSize="9.5"
              fontFamily="JetBrains Mono, monospace"
            >
              Flow {formatVal(ft101)} m³/h
            </text>
          </g>

          {/* Gauge: PT-101 Discharge Pressure */}
          <RadialGaugeSvg
            cx={345}
            cy={158}
            label="PT-101"
            value={pt101?.currentEng ?? 0}
            unit="Bar"
            max={100}
            warnAt={70}
            critAt={85}
          />

          {/* === EQUIPMENT 4: SYNTHESIS REACTOR R-201 === */}
          <g
            transform={`translate(${posR201.x}, ${posR201.y})`}
            role={readOnly ? undefined : 'button'}
            tabIndex={readOnly ? undefined : 0}
            aria-label="Adjust Synthesis Reactor R-201 Temperature Setpoint"
            onClick={() =>
              builderMode
                ? setSelectedNodeId('node-r201')
                : triggerControl('R201_TEMP_SP', 'Reactor R-201 Heater Setpoint')
            }
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                triggerControl('R201_TEMP_SP', 'Reactor R-201 Heater Setpoint');
              }
            }}
            className={readOnly ? '' : 'cursor-pointer'}
          >
            {/* Outer Cooling Jacket */}
            <rect
              x="-7"
              y="32"
              width="134"
              height="142"
              rx="16"
              fill="none"
              stroke="#1E3A5F"
              strokeWidth="4"
              strokeDasharray="6 3"
            />
            {/* Vessel Body */}
            <rect
              x="0"
              y="0"
              width="120"
              height="175"
              rx="28"
              fill="#141B24"
              stroke={
                selectedNodeId === 'node-r201'
                  ? '#F59E0B'
                  : isR201Overheat
                    ? '#EF4444'
                    : '#64748B'
              }
              strokeWidth="2.5"
            />
            <clipPath id="r201-clip">
              <rect x="4" y="4" width="112" height="167" rx="24" />
            </clipPath>
            <rect
              x="4"
              y={171 - (167 * r201Pct) / 100}
              width="112"
              height={(167 * r201Pct) / 100}
              fill="url(#reactor-fluid)"
              clipPath="url(#r201-clip)"
            />
            {/* Agitator Shaft */}
            <line x1="60" y1="-16" x2="60" y2="145" stroke="#94A3B8" strokeWidth="2.5" />
            <rect x="44" y="-26" width="32" height="14" rx="3" fill="#1E293B" stroke="#64748B" />
            <line x1="36" y1="138" x2="84" y2="148" stroke="#CBD5E1" strokeWidth="3" />
            <line x1="36" y1="148" x2="84" y2="138" stroke="#CBD5E1" strokeWidth="3" />

            {/* Telemetry Overlay Card */}
            <rect x="12" y="36" width="96" height="82" rx="5" fill="#0B0F14" fillOpacity="0.92" stroke="#2D3949" />
            <text
              x="60"
              y="56"
              textAnchor="middle"
              fill={isR201Overheat ? '#FCA5A5' : '#FFFFFF'}
              fontSize="14"
              fontFamily="JetBrains Mono, monospace"
              fontWeight="700"
            >
              {formatVal(r201Temp)} °C
            </text>
            <text x="60" y="72" textAnchor="middle" fill="#60A5FA" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
              SP {formatVal(r201TempSp)} °C
            </text>
            <text x="60" y="90" textAnchor="middle" fill="#E2E8F0" fontSize="10.5" fontFamily="JetBrains Mono, monospace">
              {formatVal(r201Press)} Bar
            </text>
            <text x="60" y="107" textAnchor="middle" fill="#94A3B8" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
              Lvl {formatVal(r201Lvl)}% · {formatVal(m201Rpm)} RPM
            </text>

            <text x="60" y="-34" textAnchor="middle" fill="#E8EEF5" fontSize="12" fontWeight="700">
              R-201 Synthesis Reactor
            </text>
            {showTagIds && (
              <g>
                <rect x="8" y="182" width="104" height="16" rx="3" fill="#0D1117" fillOpacity="0.92" />
                <text x="60" y="193" textAnchor="middle" fill="#64748B" fontSize="9" fontFamily="JetBrains Mono, monospace">
                  R201_TEMP · OPC-UA
                </text>
              </g>
            )}
          </g>

          {/* Gauge: R-201 Vessel Pressure */}
          <RadialGaugeSvg
            cx={724}
            cy={148}
            label="R-201 Press"
            value={r201Press?.currentEng ?? 0}
            unit="Bar"
            max={100}
            warnAt={68}
            critAt={78}
          />

          {/* === EQUIPMENT 5: COOLING VALVE CV-201 === */}
          <g
            transform={`translate(${posCv201.x + 50}, ${posCv201.y})`}
            role={readOnly ? undefined : 'button'}
            tabIndex={readOnly ? undefined : 0}
            aria-label="Adjust Cooling Jacket Control Valve CV-201"
            onClick={() =>
              builderMode
                ? setSelectedNodeId('node-cv201')
                : triggerControl('CV201_POS', 'Cooling Jacket Valve CV-201')
            }
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                triggerControl('CV201_POS', 'Cooling Jacket Valve CV-201');
              }
            }}
            className={readOnly ? '' : 'cursor-pointer'}
          >
            <polygon
              points="-18,-11 0,0 -18,11"
              fill="#0E2A38"
              stroke={selectedNodeId === 'node-cv201' ? '#F59E0B' : '#06B6D4'}
              strokeWidth="2"
            />
            <polygon
              points="18,-11 0,0 18,11"
              fill="#0E2A38"
              stroke={selectedNodeId === 'node-cv201' ? '#F59E0B' : '#06B6D4'}
              strokeWidth="2"
            />
            <text x="0" y="26" textAnchor="middle" fill="#E2E8F0" fontSize="10" fontWeight="600">
              CV-201 Cooling ·{' '}
              <tspan fill="#38BDF8" fontFamily="JetBrains Mono, monospace">
                {formatVal(cv201)}%
              </tspan>
            </text>
          </g>

          {/* === EQUIPMENT 6: DISPATCH PUMP P-202 === */}
          <g
            transform={`translate(${posP202.x}, ${posP202.y})`}
            role={readOnly ? undefined : 'button'}
            tabIndex={readOnly ? undefined : 0}
            aria-label={`Control Dispatch Pump P-202 (${p202Style.label})`}
            onClick={() =>
              builderMode
                ? setSelectedNodeId('node-p202')
                : triggerControl('P202_RUN', 'Product Dispatch Pump P-202')
            }
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                triggerControl('P202_RUN', 'Product Dispatch Pump P-202');
              }
            }}
            className={readOnly ? '' : 'cursor-pointer'}
          >
            <circle
              cx="0"
              cy="0"
              r="24"
              fill={p202Style.fill}
              stroke={selectedNodeId === 'node-p202' ? '#F59E0B' : p202Style.stroke}
              strokeWidth="2.5"
            />
            <polygon points="-7,-10 12,0 -7,10" fill={p202Style.stroke} />
            <text x="0" y="-32" textAnchor="middle" fill="#E8EEF5" fontSize="11" fontWeight="600">
              P-202 Pump
            </text>
            <text
              x="0"
              y="39"
              textAnchor="middle"
              fill={p202Style.text}
              fontSize="10"
              fontFamily="JetBrains Mono, monospace"
              fontWeight="700"
            >
              {p202Style.label} · {formatVal(ft202)} m³/h
            </text>
          </g>

          {/* === EQUIPMENT 7: PRODUCT STORAGE TANK TK-301 === */}
          <g
            transform={`translate(${posTk301.x}, ${posTk301.y})`}
            onClick={() => builderMode && setSelectedNodeId('node-tk301')}
            className={builderMode ? 'cursor-move' : ''}
          >
            <rect
              x="0"
              y="0"
              width="98"
              height="150"
              rx="14"
              fill="#141B24"
              stroke={
                selectedNodeId === 'node-tk301'
                  ? '#F59E0B'
                  : hasActiveAlarm('TK301_LVL')
                    ? '#F59E0B'
                    : '#475569'
              }
              strokeWidth="2"
            />
            <clipPath id="tk301-clip">
              <rect x="3" y="3" width="92" height="144" rx="11" />
            </clipPath>
            <rect
              x="3"
              y={147 - (144 * tk301Pct) / 100}
              width="92"
              height={(144 * tk301Pct) / 100}
              fill="#15803D"
              fillOpacity="0.72"
              clipPath="url(#tk301-clip)"
            />
            {showAlarmLimits && (
              <line
                x1="4"
                y1={147 - 144 * 0.88}
                x2="94"
                y2={147 - 144 * 0.88}
                stroke="#F59E0B"
                strokeWidth="1"
                strokeDasharray="3 2"
              />
            )}
            <rect x="11" y="52" width="76" height="44" rx="4" fill="#0B0F14" fillOpacity="0.88" stroke="#2D3949" />
            <text x="49" y="69" textAnchor="middle" fill="#FFFFFF" fontSize="13" fontFamily="JetBrains Mono, monospace" fontWeight="700">
              {formatVal(tk301Lvl)}%
            </text>
            <text x="49" y="86" textAnchor="middle" fill="#94A3B8" fontSize="10" fontFamily="JetBrains Mono, monospace">
              {formatVal(pt301)} Bar
            </text>
            <text x="49" y="-10" textAnchor="middle" fill="#E8EEF5" fontSize="11.5" fontWeight="600">
              TK-301 Storage
            </text>
            {showTagIds && (
              <text x="49" y="166" textAnchor="middle" fill="#64748B" fontSize="9" fontFamily="JetBrains Mono, monospace">
                TK301_LVL · Sparkplug
              </text>
            )}
          </g>

          {/* === EQUIPMENT 8: OUTLET HEADER VALVE XV-301 === */}
          <g
            transform={`translate(${posXv301.x}, ${posXv301.y})`}
            role={readOnly ? undefined : 'button'}
            tabIndex={readOnly ? undefined : 0}
            aria-label={`Control Outlet Header Valve XV-301 (${xv301Style.label})`}
            onClick={() =>
              builderMode
                ? setSelectedNodeId('node-xv301')
                : triggerControl('XV301_CMD', 'Outlet Header Valve XV-301')
            }
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                triggerControl('XV301_CMD', 'Outlet Header Valve XV-301');
              }
            }}
            className={readOnly ? '' : 'cursor-pointer'}
          >
            <polygon
              points="-18,-12 0,0 -18,12"
              fill={xv301Style.fill}
              stroke={selectedNodeId === 'node-xv301' ? '#F59E0B' : xv301Style.stroke}
              strokeWidth="2"
            />
            <polygon
              points="18,-12 0,0 18,12"
              fill={xv301Style.fill}
              stroke={selectedNodeId === 'node-xv301' ? '#F59E0B' : xv301Style.stroke}
              strokeWidth="2"
            />
            <line x1="0" y1="0" x2="0" y2="-18" stroke={xv301Style.stroke} strokeWidth="2" />
            <rect
              x="-10"
              y="-26"
              width="20"
              height="9"
              rx="2"
              fill={xv301Style.fill}
              stroke={xv301Style.stroke}
              strokeWidth="1.5"
            />
            <text x="0" y="-33" textAnchor="middle" fill="#E2E8F0" fontSize="10.5" fontWeight="600">
              XV-301
            </text>
            <text
              x="0"
              y="26"
              textAnchor="middle"
              fill={isXv301Open ? '#86EFAC' : '#FCA5A5'}
              fontSize="9.5"
              fontFamily="JetBrains Mono, monospace"
              fontWeight="600"
            >
              {xv301Style.label}
            </text>
          </g>

          {/* Gauge: PT-301 Dispatch Header Pressure */}
          <RadialGaugeSvg
            cx={1045}
            cy={158}
            label="PT-301"
            value={pt301?.currentEng ?? 0}
            unit="Bar"
            max={100}
            warnAt={60}
            critAt={72}
          />
        </svg>
      </div>

      {/* Accessible Native Two-Step Control Command Strip (Hidden on Public Read-Only Route) */}
      {!readOnly && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#222C38] bg-[#121820] px-4 py-3">
          <div className="text-xs text-slate-400">
            <span className="font-semibold text-slate-200">Quick Equipment Control:</span>{' '}
            {canWrite
              ? 'Select an actuator to open two-step interlock confirmation'
              : 'Command execution locked for current RBAC role'}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!canWrite}
              onClick={() => triggerControl('P101_RUN', 'Feed Transfer Pump P-101')}
              className="rounded border border-[#2D3848] bg-[#1A222D] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-blue-500/60 hover:text-white disabled:opacity-40 transition-colors whitespace-nowrap"
            >
              P-101 Pump ({p101Style.label})
            </button>
            <button
              type="button"
              disabled={!canWrite}
              onClick={() => triggerControl('XV101_CMD', 'Feed Inlet Valve XV-101')}
              className="rounded border border-[#2D3848] bg-[#1A222D] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-blue-500/60 hover:text-white disabled:opacity-40 transition-colors whitespace-nowrap"
            >
              XV-101 Inlet ({xv101Style.label})
            </button>
            <button
              type="button"
              disabled={!canWrite}
              onClick={() => triggerControl('R201_TEMP_SP', 'Reactor R-201 Heater Setpoint')}
              className="rounded border border-[#2D3848] bg-[#1A222D] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-blue-500/60 hover:text-white disabled:opacity-40 transition-colors whitespace-nowrap font-mono tabular-nums"
            >
              R-201 Setpoint ({formatVal(r201TempSp)} °C)
            </button>
            <button
              type="button"
              disabled={!canWrite}
              onClick={() => triggerControl('CV201_POS', 'Cooling Jacket Valve CV-201')}
              className="rounded border border-[#2D3848] bg-[#1A222D] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-blue-500/60 hover:text-white disabled:opacity-40 transition-colors whitespace-nowrap font-mono tabular-nums"
            >
              CV-201 Cooling ({formatVal(cv201)}%)
            </button>
            <button
              type="button"
              disabled={!canWrite}
              onClick={() => triggerControl('P202_RUN', 'Product Dispatch Pump P-202')}
              className="rounded border border-[#2D3848] bg-[#1A222D] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-blue-500/60 hover:text-white disabled:opacity-40 transition-colors whitespace-nowrap"
            >
              P-202 Pump ({p202Style.label})
            </button>
            <button
              type="button"
              disabled={!canWrite}
              onClick={() => triggerControl('XV301_CMD', 'Outlet Header Valve XV-301')}
              className="rounded border border-[#2D3848] bg-[#1A222D] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-blue-500/60 hover:text-white disabled:opacity-40 transition-colors whitespace-nowrap"
            >
              XV-301 Outlet ({xv301Style.label})
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
