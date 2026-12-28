import React, { useMemo, useState } from 'react';
import { flexRender } from '@tanstack/react-table';
import {
  useLegacyTable,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  type LegacyColumnDef,
} from '@tanstack/react-table/legacy';
import { ArrowUpDown, Lock, Plus, SlidersHorizontal, Search } from 'lucide-react';
import { scaleRawToEngineering } from '../../packages/shared/src/scaling';
import type { IndustrialTag, PlcDevice } from '../../packages/shared/src/types';

interface TagDatabaseViewProps {
  tags: IndustrialTag[];
  plcs: PlcDevice[];
  canConfigure: boolean;
  canWrite: boolean;
  onUpdateTag: (tagId: string, patch: Partial<IndustrialTag>) => Promise<void>;
  onCreateTag: (payload: {
    tagName: string;
    description: string;
    plcId: string;
    registerAddress: string;
    dataType: IndustrialTag['dataType'];
    unit: string;
    rawMin: number;
    rawMax: number;
    engMin: number;
    engMax: number;
    deadband: number;
    permission: IndustrialTag['permission'];
    area: string;
  }) => Promise<void>;
  onSelectControlTag: (tagName: string, label: string) => void;
}

export const TagDatabaseView: React.FC<TagDatabaseViewProps> = ({
  tags,
  plcs,
  canConfigure,
  canWrite,
  onUpdateTag,
  onCreateTag,
  onSelectControlTag,
}) => {
  const [globalFilter, setGlobalFilter] = useState('');
  const [areaFilter, setAreaFilter] = useState('ALL');
  const [sorting, setSorting] = useState<Array<{ id: string; desc: boolean }>>([]);
  const [editingTag, setEditingTag] = useState<IndustrialTag | null>(null);
  const [testRawInput, setTestRawInput] = useState<string>('12');
  const [showNewForm, setShowNewForm] = useState(false);

  // Edit form fields
  const [editRawMin, setEditRawMin] = useState('4');
  const [editRawMax, setEditRawMax] = useState('20');
  const [editEngMin, setEditEngMin] = useState('0');
  const [editEngMax, setEditEngMax] = useState('100');
  const [editDeadband, setEditDeadband] = useState('0.2');
  const [editRegister, setEditRegister] = useState('');
  const [editPerm, setEditPerm] = useState<IndustrialTag['permission']>('READ_ONLY');

  // New tag fields
  const [newTagName, setNewTagName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newPlcId, setNewPlcId] = useState(plcs[0]?.id ?? 'plc-01');
  const [newRegister, setNewRegister] = useState('40025');
  const [newDataType, setNewDataType] = useState<IndustrialTag['dataType']>('ANALOG_IN');
  const [newUnit, setNewUnit] = useState('Bar');
  const [newArea, setNewArea] = useState('Feed Prep');
  const [newRawMin, setNewRawMin] = useState('4');
  const [newRawMax, setNewRawMax] = useState('20');
  const [newEngMin, setNewEngMin] = useState('0');
  const [newEngMax, setNewEngMax] = useState('100');
  const [newDeadband, setNewDeadband] = useState('0.25');
  const [newPerm, setNewPerm] = useState<IndustrialTag['permission']>('READ_ONLY');
  const [formError, setFormError] = useState<string | null>(null);

  const plcMap = useMemo(() => new Map(plcs.map((p) => [p.id, p.code])), [plcs]);

  const areas = useMemo(() => {
    const set = new Set(tags.map((t) => t.area));
    return ['ALL', ...Array.from(set)];
  }, [tags]);

  const filteredData = useMemo(() => {
    if (areaFilter === 'ALL') return tags;
    return tags.filter((t) => t.area === areaFilter);
  }, [tags, areaFilter]);

  const openEditor = (tag: IndustrialTag) => {
    setEditingTag(tag);
    setEditRawMin(String(tag.rawMin));
    setEditRawMax(String(tag.rawMax));
    setEditEngMin(String(tag.engMin));
    setEditEngMax(String(tag.engMax));
    setEditDeadband(String(tag.deadband));
    setEditRegister(tag.registerAddress);
    setEditPerm(tag.permission);
    setTestRawInput(String(tag.currentRaw));
  };

  const columns = useMemo<Array<LegacyColumnDef<IndustrialTag>>>(
    () => [
      {
        accessorKey: 'tagName',
        header: 'Tag Name & Description',
        cell: ({ row }) => (
          <div>
            <div className="font-mono font-semibold text-white">{row.original.tagName}</div>
            <div className="text-[11px] text-slate-400">{row.original.description}</div>
          </div>
        ),
      },
      {
        accessorKey: 'plcId',
        header: 'PLC / Register',
        cell: ({ row }) => (
          <div className="font-mono">
            <div className="text-slate-200">{plcMap.get(row.original.plcId) ?? row.original.plcId}</div>
            <div className="text-[11px] text-slate-400">{row.original.registerAddress}</div>
          </div>
        ),
      },
      {
        accessorKey: 'dataType',
        header: 'Type / Access',
        cell: ({ row }) => (
          <div className="font-mono text-[11px]">
            <div className="text-slate-200">{row.original.dataType}</div>
            <div className={row.original.permission === 'READ_WRITE' ? 'text-blue-400' : 'text-slate-500'}>
              {row.original.permission}
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'currentRaw',
        header: 'Raw Signal',
        cell: ({ row }) => (
          <div className="text-right font-mono tabular-nums text-slate-300">
            {row.original.currentRaw.toFixed(row.original.dataType === 'ANALOG_IN' || row.original.dataType === 'ANALOG_OUT' ? 2 : 0)}
            <div className="text-[10px] text-slate-500">
              [{row.original.rawMin}..{row.original.rawMax}]
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'currentEng',
        header: 'Scaled Eng Value',
        cell: ({ row }) => (
          <div className="text-right font-mono tabular-nums">
            <span className="font-semibold text-white">
              {row.original.currentEng.toFixed(row.original.decimals)} {row.original.unit}
            </span>
            <div className="text-[10px] text-slate-500">
              [{row.original.engMin}..{row.original.engMax}] · DB {row.original.deadband}
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'quality',
        header: 'Quality',
        cell: ({ row }) => (
          <span
            className={`font-mono text-[11px] font-medium ${
              row.original.quality === 'GOOD'
                ? 'text-emerald-400'
                : row.original.quality === 'UNCERTAIN'
                  ? 'text-amber-400'
                  : 'text-red-400'
            }`}
          >
            {row.original.quality}
          </span>
        ),
      },
      {
        id: 'actions',
        header: 'Operations',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-2">
            {row.original.permission === 'READ_WRITE' && (
              <button
                type="button"
                disabled={!canWrite}
                onClick={() => onSelectControlTag(row.original.tagName, row.original.description)}
                className="rounded border border-blue-500/40 px-2 py-1 text-[11px] font-medium text-blue-300 hover:bg-blue-950/50 disabled:opacity-40 whitespace-nowrap"
              >
                Command
              </button>
            )}
            <button
              type="button"
              disabled={!canConfigure}
              onClick={() => openEditor(row.original)}
              className="inline-flex items-center gap-1 rounded border border-[#2D3848] px-2 py-1 text-[11px] font-medium text-slate-300 hover:text-white hover:border-slate-500 disabled:opacity-40 whitespace-nowrap"
            >
              {canConfigure ? (
                <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
              ) : (
                <Lock className="h-3 w-3" aria-hidden="true" />
              )}
              Scaling
            </button>
          </div>
        ),
      },
    ],
    [canConfigure, canWrite, onSelectControlTag, plcMap]
  );

  const table = useLegacyTable({
    data: filteredData,
    columns,
    state: {
      globalFilter,
      sorting,
    },
    onGlobalFilterChange: setGlobalFilter,
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  const liveScalePreview = useMemo(() => {
    const rawNum = Number(testRawInput);
    const rMin = Number(editRawMin);
    const rMax = Number(editRawMax);
    const eMin = Number(editEngMin);
    const eMax = Number(editEngMax);
    if (![rawNum, rMin, rMax, eMin, eMax].every(Number.isFinite)) return null;
    return scaleRawToEngineering(rawNum, {
      rawMin: rMin,
      rawMax: rMax,
      engMin: eMin,
      engMax: eMax,
      decimals: 3,
    });
  }, [testRawInput, editRawMin, editRawMax, editEngMin, editEngMax]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTagName.trim() || !newDesc.trim() || !newRegister.trim()) {
      setFormError('Tag name, description, and register address are required.');
      return;
    }
    setFormError(null);
    await onCreateTag({
      tagName: newTagName.trim().toUpperCase(),
      description: newDesc.trim(),
      plcId: newPlcId,
      registerAddress: newRegister.trim(),
      dataType: newDataType,
      unit: newUnit.trim() || '%',
      rawMin: Number(newRawMin),
      rawMax: Number(newRawMax),
      engMin: Number(newEngMin),
      engMax: Number(newEngMax),
      deadband: Number(newDeadband),
      permission: newPerm,
      area: newArea,
    });
    setNewTagName('');
    setNewDesc('');
    setShowNewForm(false);
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[#242E3B] bg-[#151B23] p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500"
              aria-hidden="true"
            />
            <input
              type="search"
              value={globalFilter}
              onChange={(e) => setGlobalFilter(e.target.value)}
              placeholder="Search 24+ tags, registers, areas..."
              aria-label="Search industrial tags"
              className="w-64 rounded border border-[#2D3848] bg-[#0E1217] pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1 rounded border border-[#2A3442] bg-[#0E1217] p-0.5">
            {areas.map((area) => (
              <button
                key={area}
                type="button"
                onClick={() => setAreaFilter(area)}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  areaFilter === area
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {area}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-3">
          {!canConfigure && (
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              Scaling & Config locked for role
            </span>
          )}
          <button
            type="button"
            disabled={!canConfigure}
            onClick={() => setShowNewForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            New I/O Tag
          </button>
        </div>
      </div>

      {/* New Tag Provisioning Panel */}
      {showNewForm && canConfigure && (
        <form
          onSubmit={handleCreateSubmit}
          className="rounded-lg border border-blue-500/40 bg-[#151B23] p-4 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">Provision New Industrial I/O Tag</h3>
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="text-xs text-slate-400 hover:text-white"
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block text-slate-400 mb-1">Tag Name</label>
              <input
                type="text"
                value={newTagName}
                onChange={(e) => setNewTagName(e.target.value)}
                placeholder="PT401_PRESS"
                className="w-full rounded border border-[#2D3848] bg-[#0E1217] px-2.5 py-1.5 font-mono text-white"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-slate-400 mb-1">Description</label>
              <input
                type="text"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Cooling Header Supply Pressure"
                className="w-full rounded border border-[#2D3848] bg-[#0E1217] px-2.5 py-1.5 text-white"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">PLC Controller</label>
              <select
                value={newPlcId}
                onChange={(e) => setNewPlcId(e.target.value)}
                className="w-full rounded border border-[#2D3848] bg-[#0E1217] px-2.5 py-1.5 text-white"
              >
                {plcs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} ({p.protocol})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Register / Node ID</label>
              <input
                type="text"
                value={newRegister}
                onChange={(e) => setNewRegister(e.target.value)}
                className="w-full rounded border border-[#2D3848] bg-[#0E1217] px-2.5 py-1.5 font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Data Type</label>
              <select
                value={newDataType}
                onChange={(e) => setNewDataType(e.target.value as IndustrialTag['dataType'])}
                className="w-full rounded border border-[#2D3848] bg-[#0E1217] px-2.5 py-1.5 font-mono text-white"
              >
                <option value="ANALOG_IN">ANALOG_IN</option>
                <option value="ANALOG_OUT">ANALOG_OUT</option>
                <option value="DIGITAL_BOOL">DIGITAL_BOOL</option>
                <option value="INT_COUNTER">INT_COUNTER</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Unit & Area</label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={newUnit}
                  onChange={(e) => setNewUnit(e.target.value)}
                  className="rounded border border-[#2D3848] bg-[#0E1217] px-2 py-1.5 font-mono text-white"
                />
                <input
                  type="text"
                  value={newArea}
                  onChange={(e) => setNewArea(e.target.value)}
                  className="rounded border border-[#2D3848] bg-[#0E1217] px-2 py-1.5 text-white"
                />
              </div>
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Permission</label>
              <select
                value={newPerm}
                onChange={(e) => setNewPerm(e.target.value as IndustrialTag['permission'])}
                className="w-full rounded border border-[#2D3848] bg-[#0E1217] px-2.5 py-1.5 font-mono text-white"
              >
                <option value="READ_ONLY">READ_ONLY</option>
                <option value="READ_WRITE">READ_WRITE</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Raw Min / Max</label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  value={newRawMin}
                  onChange={(e) => setNewRawMin(e.target.value)}
                  className="rounded border border-[#2D3848] bg-[#0E1217] px-2 py-1.5 font-mono text-white"
                />
                <input
                  type="number"
                  value={newRawMax}
                  onChange={(e) => setNewRawMax(e.target.value)}
                  className="rounded border border-[#2D3848] bg-[#0E1217] px-2 py-1.5 font-mono text-white"
                />
              </div>
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Eng Min / Max</label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  value={newEngMin}
                  onChange={(e) => setNewEngMin(e.target.value)}
                  className="rounded border border-[#2D3848] bg-[#0E1217] px-2 py-1.5 font-mono text-white"
                />
                <input
                  type="number"
                  value={newEngMax}
                  onChange={(e) => setNewEngMax(e.target.value)}
                  className="rounded border border-[#2D3848] bg-[#0E1217] px-2 py-1.5 font-mono text-white"
                />
              </div>
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Deadband Filter</label>
              <input
                type="number"
                step="0.05"
                value={newDeadband}
                onChange={(e) => setNewDeadband(e.target.value)}
                className="w-full rounded border border-[#2D3848] bg-[#0E1217] px-2.5 py-1.5 font-mono text-white"
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                className="w-full rounded bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500"
              >
                Create Tag
              </button>
            </div>
          </div>
          {formError && <p className="text-xs text-red-400">{formError}</p>}
        </form>
      )}

      {/* Linear Scaling Engine Editor Drawer */}
      {editingTag && canConfigure && (
        <div className="rounded-lg border border-blue-500/50 bg-[#151B23] p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#222C38] pb-3">
            <div>
              <h3 className="text-sm font-semibold text-white">
                Linear Scaling Engine (decimal.js) · {editingTag.tagName}
              </h3>
              <p className="text-xs text-slate-400">
                Calibrate raw register range to engineering units with exact decimal precision and deadband filtering.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEditingTag(null)}
              className="text-xs text-slate-400 hover:text-white"
            >
              Close Editor
            </button>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-6 gap-3 text-xs">
            <div>
              <label className="block text-slate-400 mb-1">Register Address</label>
              <input
                type="text"
                value={editRegister}
                onChange={(e) => setEditRegister(e.target.value)}
                className="w-full rounded border border-[#2D3848] bg-[#0E1217] px-2.5 py-1.5 font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Raw Min</label>
              <input
                type="number"
                step="0.1"
                value={editRawMin}
                onChange={(e) => setEditRawMin(e.target.value)}
                className="w-full rounded border border-[#2D3848] bg-[#0E1217] px-2.5 py-1.5 font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Raw Max</label>
              <input
                type="number"
                step="0.1"
                value={editRawMax}
                onChange={(e) => setEditRawMax(e.target.value)}
                className="w-full rounded border border-[#2D3848] bg-[#0E1217] px-2.5 py-1.5 font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Eng Min ({editingTag.unit})</label>
              <input
                type="number"
                step="0.1"
                value={editEngMin}
                onChange={(e) => setEditEngMin(e.target.value)}
                className="w-full rounded border border-[#2D3848] bg-[#0E1217] px-2.5 py-1.5 font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Eng Max ({editingTag.unit})</label>
              <input
                type="number"
                step="0.1"
                value={editEngMax}
                onChange={(e) => setEditEngMax(e.target.value)}
                className="w-full rounded border border-[#2D3848] bg-[#0E1217] px-2.5 py-1.5 font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Deadband</label>
              <input
                type="number"
                step="0.05"
                value={editDeadband}
                onChange={(e) => setEditDeadband(e.target.value)}
                className="w-full rounded border border-[#2D3848] bg-[#0E1217] px-2.5 py-1.5 font-mono text-white"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 rounded border border-[#25303E] bg-[#0E1217] px-4 py-3 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-slate-400">Live Calibration Check:</span>
              <label className="inline-flex items-center gap-2">
                <span className="text-slate-300">Raw Input</span>
                <input
                  type="number"
                  step="0.5"
                  value={testRawInput}
                  onChange={(e) => setTestRawInput(e.target.value)}
                  className="w-24 rounded border border-[#2D3848] bg-[#151B23] px-2 py-1 font-mono text-white"
                />
              </label>
              <span className="text-slate-500">→</span>
              <span className="font-mono font-semibold text-blue-300 tabular-nums">
                {liveScalePreview
                  ? `${liveScalePreview.engValue} ${editingTag.unit} (${liveScalePreview.quality})`
                  : 'Invalid bounds'}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <select
                value={editPerm}
                onChange={(e) => setEditPerm(e.target.value as IndustrialTag['permission'])}
                aria-label="Tag permission"
                className="rounded border border-[#2D3848] bg-[#151B23] px-2.5 py-1.5 font-mono text-xs text-white"
              >
                <option value="READ_ONLY">READ_ONLY</option>
                <option value="READ_WRITE">READ_WRITE</option>
              </select>
              <button
                type="button"
                onClick={async () => {
                  await onUpdateTag(editingTag.id, {
                    registerAddress: editRegister,
                    rawMin: Number(editRawMin),
                    rawMax: Number(editRawMax),
                    engMin: Number(editEngMin),
                    engMax: Number(editEngMax),
                    deadband: Number(editDeadband),
                    permission: editPerm,
                  });
                  setEditingTag(null);
                }}
                className="rounded bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-500"
              >
                Save Scaling Config
              </button>
            </div>
          </div>
        </div>
      )}

      {/* High-Density TanStack Data Grid */}
      <div className="rounded-lg border border-[#242E3B] bg-[#151B23] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#222C38] bg-[#11161D] text-slate-400">
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id}>
                  {hg.headers.map((header) => (
                    <th key={header.id} className="px-4 py-2.5 font-medium whitespace-nowrap">
                      {header.isPlaceholder ? null : header.column.getCanSort() ? (
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className="inline-flex items-center gap-1 hover:text-white transition-colors"
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          <ArrowUpDown className="h-3 w-3 opacity-60" aria-hidden="true" />
                        </button>
                      ) : (
                        flexRender(header.column.columnDef.header, header.getContext())
                      )}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody className="divide-y divide-[#1E2733]">
              {table.getRowModel().rows.length === 0 ? (
                <tr>
                  <td colSpan={columns.length} className="px-4 py-8 text-center text-slate-400">
                    No industrial tags match your filter criteria.
                  </td>
                </tr>
              ) : (
                table.getRowModel().rows.map((row) => (
                  <tr key={row.id} className="hover:bg-[#1A222D]/60 transition-colors">
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className="px-4 py-2.5">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
