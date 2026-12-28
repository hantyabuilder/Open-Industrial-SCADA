import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Bell,
  Cpu,
  Database,
  FileText,
  Gauge,
  Heart,
  Menu,
  Shield,
  TrendingUp,
  Tv,
  X,
} from 'lucide-react';
import {
  acknowledgeAlarm,
  acknowledgeAllAlarms,
  createIndustrialTag,
  downloadHistorianCsv,
  downloadShiftPdfReport,
  fetchSnapshot,
  sendTagCommand,
  updateAlarmRule,
  updateMimicNodePosition,
  updateSimulatorControl,
  updateTagConfiguration,
  upsertPlcDevice,
} from './lib/api';
import { AlarmBanner } from './components/AlarmBanner';
import { HmiMimicCanvas } from './components/HmiMimicCanvas';
import { SimulatorPanel } from './components/SimulatorPanel';
import { ControlCommandModal } from './components/ControlCommandModal';
import { AlarmConsoleView } from './components/AlarmConsoleView';
import { TagDatabaseView } from './components/TagDatabaseView';
import { PlcRegistryView } from './components/PlcRegistryView';
import { HistorianView } from './components/HistorianView';
import { AuditLogView } from './components/AuditLogView';
import { AuthRoleModal } from './components/AuthRoleModal';
import { PublicFacilityMimic } from './components/PublicFacilityMimic';
import { getRoleCapabilities, ROLE_LABELS } from '../packages/shared/src/rbac';
import { DEFAULT_FACILITY_CODE, SEED_USERS } from '../packages/shared/src/seed-data';
import type {
  AlarmRule,
  FacilitySnapshot,
  IndustrialTag,
  PlcDevice,
  ScadaUser,
  SimulatorScenario,
} from '../packages/shared/src/types';

type ActiveTab = 'mimic' | 'alarms' | 'tags' | 'plcs' | 'historian' | 'audit';

function parsePublicMimicCode(pathname: string): string | null {
  const match = pathname.match(/^\/mimic\/([^/]+)\/?$/i);
  return match ? decodeURIComponent(match[1]) : null;
}

const DEFAULT_USER: ScadaUser = {
  id: SEED_USERS[0].id,
  email: SEED_USERS[0].email,
  name: SEED_USERS[0].name,
  role: SEED_USERS[0].role,
  facilityCode: SEED_USERS[0].facilityCode,
};

export function App() {
  const [pathname, setPathname] = useState<string>(() => window.location.pathname);
  const [activeTab, setActiveTab] = useState<ActiveTab>('mimic');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [currentUser, setCurrentUser] = useState<ScadaUser>(DEFAULT_USER);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const [snapshot, setSnapshot] = useState<FacilitySnapshot | null>(null);
  const [streamConnected, setStreamConnected] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [controlTarget, setControlTarget] = useState<{
    tag: IndustrialTag;
    label: string;
  } | null>(null);

  const [toast, setToast] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const showToast = useCallback((kind: 'success' | 'error', text: string) => {
    setToast({ kind, text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  // Listen for browser back/forward navigation
  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigatePath = useCallback((nextPath: string) => {
    window.history.pushState({}, '', nextPath);
    setPathname(nextPath);
  }, []);

  const publicFacilityCode = parsePublicMimicCode(pathname);

  // Live SSE Stream for Authenticated Workbench
  useEffect(() => {
    if (publicFacilityCode) return;

    let closed = false;
    fetchSnapshot()
      .then((data) => {
        if (!closed) {
          setSnapshot(data);
          setLoadError(null);
        }
      })
      .catch((err) => {
        if (!closed) {
          setLoadError(err instanceof Error ? err.message : 'Unable to connect to SCADA API.');
        }
      });

    const source = new EventSource('/api/stream/tags');
    source.onopen = () => {
      if (!closed) setStreamConnected(true);
    };
    source.onmessage = (event) => {
      if (closed) return;
      try {
        const nextSnap = JSON.parse(event.data) as FacilitySnapshot;
        setSnapshot(nextSnap);
        setStreamConnected(true);
        setLoadError(null);
      } catch {
        // Ignore malformed frames
      }
    };
    source.onerror = () => {
      if (!closed) setStreamConnected(false);
    };

    return () => {
      closed = true;
      source.close();
    };
  }, [publicFacilityCode]);

  const capabilities = useMemo(() => getRoleCapabilities(currentUser.role), [currentUser.role]);

  const tagCountsByPlc = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const t of snapshot?.tags ?? []) {
      counts[t.plcId] = (counts[t.plcId] ?? 0) + 1;
    }
    return counts;
  }, [snapshot?.tags]);

  const sponsorUrl = (import.meta.env.VITE_SPONSOR_URL as string | undefined) || '';

  // Dedicated No-Login Public Read-Only Facility TV Route
  if (publicFacilityCode) {
    return (
      <PublicFacilityMimic
        facilityCode={publicFacilityCode}
        onExitPublicView={() => navigatePath('/')}
      />
    );
  }

  const unackCount = snapshot?.alarms.filter((a) => a.state === 'ACTIVE_UNACK').length ?? 0;
  const onlinePlcs = snapshot?.plcs.filter((p) => p.status === 'ONLINE').length ?? 0;

  const findTag = (tagName: string) => snapshot?.tags.find((t) => t.tagName === tagName);

  const handleOpenControl = (tagName: string, label: string) => {
    const tag = findTag(tagName);
    if (!tag) return;
    if (!capabilities.canWriteSetpointOrControl) {
      showToast('error', `Command execution is locked for role ${currentUser.role}.`);
      return;
    }
    setControlTarget({ tag, label });
  };

  const handleConfirmCommand = async (tagId: string, value: number, reason: string) => {
    const updated = await sendTagCommand(currentUser, tagId, value, reason);
    showToast(
      'success',
      `Command confirmed: ${updated.tagName} set to ${updated.currentEng} ${updated.unit}`
    );
  };

  const handleAckAlarm = async (alarmId: string, note?: string) => {
    try {
      await acknowledgeAlarm(currentUser, alarmId, note);
      showToast('success', 'ISA-18.2 alarm acknowledged and logged to immutable audit trail.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to acknowledge alarm.');
    }
  };

  const handleAckAllAlarms = async (note?: string) => {
    try {
      const count = await acknowledgeAllAlarms(currentUser, note);
      showToast('success', `Acknowledged ${count} active ISA-18.2 alarms.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Batch acknowledge failed.');
    }
  };

  const handleUpdateAlarmRule = async (ruleId: string, patch: Partial<AlarmRule>) => {
    try {
      await updateAlarmRule(currentUser, ruleId, patch);
      showToast('success', 'Updated ISA-18.2 alarm threshold & deadband hysteresis rule.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Rule update failed.');
    }
  };

  const handleUpdateTag = async (tagId: string, patch: Partial<IndustrialTag>) => {
    try {
      const updated = await updateTagConfiguration(currentUser, tagId, patch);
      showToast('success', `Saved decimal.js linear scaling config for ${updated.tagName}.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Tag config update failed.');
    }
  };

  const handleCreateTag = async (payload: Parameters<typeof createIndustrialTag>[1]) => {
    try {
      const created = await createIndustrialTag(currentUser, payload);
      showToast('success', `Provisioned tag ${created.tagName} (${created.registerAddress}).`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to create tag.');
    }
  };

  const handleUpsertPlc = async (payload: Partial<PlcDevice>) => {
    try {
      const plc = await upsertPlcDevice(currentUser, payload);
      showToast('success', `Updated PLC gateway ${plc.code} (${plc.protocol}).`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'PLC registry update failed.');
    }
  };

  const handleUpdateSimulator = async (patch: {
    running?: boolean;
    speedMultiplier?: number;
    activeScenario?: SimulatorScenario;
  }) => {
    try {
      await updateSimulatorControl(currentUser, patch);
      if (patch.activeScenario) {
        showToast('success', `Simulator scenario switched to ${patch.activeScenario}.`);
      }
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Simulator update locked.');
    }
  };

  const handleMoveMimicNode = async (nodeId: string, x: number, y: number) => {
    try {
      await updateMimicNodePosition(currentUser, nodeId, x, y);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Layout move rejected.');
    }
  };

  const handleExportPdf = async () => {
    try {
      await downloadShiftPdfReport(currentUser);
      showToast('success', 'Generated Shift SCADA Operations & Alarm Audit Log PDF.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'PDF export failed.');
    }
  };

  const handleExportCsv = async (tagIds: string[], hours: number) => {
    try {
      await downloadHistorianCsv(currentUser, tagIds, hours);
      showToast('success', `Exported ${hours}h raw historian time-series CSV.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'CSV export failed.');
    }
  };

  const navItems: Array<{
    id: ActiveTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string;
  }> = [
    { id: 'mimic', label: 'HMI Mimic', icon: Gauge },
    {
      id: 'alarms',
      label: 'ISA-18.2 Alarms',
      icon: Bell,
      badge: unackCount > 0 ? String(unackCount) : undefined,
    },
    { id: 'tags', label: 'Tag Database', icon: Database, badge: snapshot ? String(snapshot.tags.length) : undefined },
    { id: 'plcs', label: 'PLC Gateways', icon: Cpu, badge: snapshot ? `${onlinePlcs}/${snapshot.plcs.length}` : undefined },
    { id: 'historian', label: 'Tag Historian', icon: TrendingUp },
    { id: 'audit', label: 'Audit & Reports', icon: FileText },
  ];

  const tabTitles: Record<ActiveTab, string> = {
    mimic: 'Interactive HMI Mimic & Live Simulator',
    alarms: 'ISA-18.2 Alarm Management & Flood Analytics',
    tags: 'Industrial Tag Database & Linear Scaling Engine',
    plcs: 'PLC / RTU Protocol Gateway Registry',
    historian: 'High-Resolution Tag Historian',
    audit: 'Immutable Audit Log & Shift Reports',
  };

  return (
    <div className="min-h-screen bg-[#0E1217] text-[#E8EEF5] flex">
      {/* Persistent Desktop Sidebar (248px) */}
      <aside className="hidden lg:flex sticky top-0 h-screen w-[248px] shrink-0 flex-col border-r border-[#222C38] bg-[#12171E]">
        <div className="flex items-center gap-2.5 border-b border-[#222C38] px-5 py-4">
          <Activity className="h-5 w-5 text-blue-500 shrink-0" aria-hidden="true" />
          <span className="font-display text-sm font-bold text-white whitespace-nowrap">
            Open Industrial SCADA
          </span>
        </div>

        <nav aria-label="SCADA Modules" className="flex-1 px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex w-full items-center justify-between rounded-md px-3 py-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:bg-[#1B232E] hover:text-white'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {item.label}
                </span>
                {item.badge && (
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      item.id === 'alarms' && unackCount > 0
                        ? isActive
                          ? 'text-white font-bold'
                          : 'text-red-400 font-bold'
                        : isActive
                          ? 'text-blue-100'
                          : 'text-slate-500'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}

          <div className="pt-4 mt-4 border-t border-[#222C38]">
            <button
              type="button"
              onClick={() => navigatePath(`/mimic/${DEFAULT_FACILITY_CODE}`)}
              className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-xs font-medium text-slate-300 hover:bg-[#1B232E] hover:text-white transition-colors whitespace-nowrap"
            >
              <Tv className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
              Public TV Mimic
            </button>
          </div>
        </nav>

        {/* RBAC Active Operator Footer */}
        <div className="border-t border-[#222C38] p-3 space-y-2.5">
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            className="w-full rounded border border-[#2A3442] bg-[#161D26] p-2.5 text-left hover:border-blue-500/60 transition-colors"
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-white truncate">{currentUser.name}</span>
              <Shield className="h-3.5 w-3.5 text-blue-400 shrink-0" aria-hidden="true" />
            </div>
            <div className="mt-0.5 text-[11px] font-mono text-slate-400 truncate">
              {ROLE_LABELS[currentUser.role]}
            </div>
            <div className="mt-1 text-[10px] text-blue-400">Switch Role / Sign In</div>
          </button>

          <div className="flex items-center justify-between px-1 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1.5 font-mono">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  streamConnected ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
                aria-hidden="true"
              />
              {streamConnected ? 'SSE Live' : 'Reconnecting'}
            </span>
            {sponsorUrl ? (
              <a
                href={sponsorUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-slate-400 hover:text-white"
              >
                <Heart className="h-3 w-3 text-rose-400" aria-hidden="true" />
                Sponsor
              </a>
            ) : (
              <span className="font-mono">Apache-2.0</span>
            )}
          </div>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/70" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative z-10 flex w-64 flex-col bg-[#12171E] border-r border-[#222C38]">
            <div className="flex items-center justify-between border-b border-[#222C38] px-4 py-4">
              <span className="font-display text-sm font-bold text-white">Open Industrial SCADA</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-1 text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex w-full items-center justify-between rounded px-3 py-2.5 text-xs font-medium ${
                      activeTab === item.id
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-300 hover:bg-[#1B232E]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Icon className="h-4 w-4" />
                      {item.label}
                    </span>
                    {item.badge && <span className="font-mono text-[11px]">{item.badge}</span>}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  navigatePath(`/mimic/${DEFAULT_FACILITY_CODE}`);
                }}
                className="flex w-full items-center gap-2.5 rounded px-3 py-2.5 text-xs font-medium text-slate-300 hover:bg-[#1B232E]"
              >
                <Tv className="h-4 w-4" />
                Public TV Mimic
              </button>
            </nav>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Contextual Top Bar */}
        <header className="flex items-center justify-between gap-4 border-b border-[#222C38] bg-[#12171E] px-4 lg:px-6 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="text-[11px] font-mono text-slate-400 truncate">
                {snapshot?.facilityCode ?? DEFAULT_FACILITY_CODE} / {snapshot?.site ?? 'Houston Gulf Sector'}
              </div>
              <h1 className="font-display text-sm sm:text-base font-bold text-white truncate">
                {tabTitles[activeTab]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 rounded border border-[#2D3848] bg-[#18202B] px-3 py-1.5 text-xs font-medium text-slate-200 hover:text-white whitespace-nowrap shrink-0"
            >
              <Shield className="h-3.5 w-3.5 text-blue-400" aria-hidden="true" />
              {currentUser.role}
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              className="inline-flex items-center gap-1.5 rounded bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
            >
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              Shift PDF Report
            </button>
          </div>
        </header>

        {/* Live ISA-18.2 Unacknowledged Alarm Banner */}
        {snapshot && (
          <AlarmBanner
            alarms={snapshot.alarms}
            canAcknowledge={capabilities.canAcknowledgeAlarm}
            onAcknowledge={(id) => handleAckAlarm(id)}
            onOpenConsole={() => setActiveTab('alarms')}
          />
        )}

        {/* Toast Feedback */}
        {toast && (
          <div
            role="status"
            className={`mx-4 lg:mx-6 mt-4 rounded border px-4 py-2.5 text-xs font-medium flex items-center justify-between ${
              toast.kind === 'success'
                ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-200'
                : 'border-red-500/40 bg-red-950/40 text-red-200'
            }`}
          >
            <span>{toast.text}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss message"
              className="ml-4 text-xs opacity-70 hover:opacity-100"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Active Workspace Viewport */}
        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto space-y-6">
          {loadError ? (
            <div className="rounded-lg border border-red-500/40 bg-[#151B23] p-6 text-sm text-red-300">
              {loadError}
            </div>
          ) : !snapshot ? (
            <div className="rounded-lg border border-[#242E3B] bg-[#151B23] p-12 text-center font-mono text-xs text-slate-400">
              Initializing SCADA telemetry stream and loading 24 industrial tags...
            </div>
          ) : (
            <>
              {activeTab === 'mimic' && (
                <div className="space-y-6">
                  {/* Live KPI Row */}
                  <div className="grid grid-cols-2 lg:grid-cols-5 gap-px bg-[#242E3B] rounded-lg overflow-hidden border border-[#242E3B]">
                    <div className="bg-[#151B23] p-4">
                      <div className="text-xs text-slate-400">Reactor R-201 Core</div>
                      <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-white">
                        {findTag('R201_TEMP')?.currentEng.toFixed(1) ?? '--'}
                        <span className="ml-1 text-xs font-normal text-slate-400">°C</span>
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                        SP {findTag('R201_TEMP_SP')?.currentEng.toFixed(1) ?? '--'} °C
                      </div>
                    </div>
                    <div className="bg-[#151B23] p-4">
                      <div className="text-xs text-slate-400">Feed Tank TK-101</div>
                      <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-white">
                        {findTag('TK101_LVL')?.currentEng.toFixed(1) ?? '--'}
                        <span className="ml-1 text-xs font-normal text-slate-400">%</span>
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                        {findTag('FT101_FLOW')?.currentEng.toFixed(1) ?? '--'} m³/h
                      </div>
                    </div>
                    <div className="bg-[#151B23] p-4">
                      <div className="text-xs text-slate-400">P-101 Discharge</div>
                      <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-white">
                        {findTag('PT101_PRESS')?.currentEng.toFixed(2) ?? '--'}
                        <span className="ml-1 text-xs font-normal text-slate-400">Bar</span>
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                        Vib {findTag('P101_VIB')?.currentEng.toFixed(2) ?? '--'} mm/s
                      </div>
                    </div>
                    <div className="bg-[#151B23] p-4">
                      <div className="text-xs text-slate-400">Line 1 Power / Batches</div>
                      <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-white">
                        {findTag('LINE1_KW')?.currentEng.toFixed(1) ?? '--'}
                        <span className="ml-1 text-xs font-normal text-slate-400">kW</span>
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                        #{findTag('BATCH_CNT')?.currentEng ?? 0} batches
                      </div>
                    </div>
                    <div className="bg-[#151B23] p-4">
                      <div className="text-xs text-slate-400">PLC Gateways</div>
                      <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-400">
                        {onlinePlcs}/{snapshot.plcs.length}
                        <span className="ml-1 text-xs font-normal text-slate-400">ONLINE</span>
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                        {snapshot.tags.length} tags polling
                      </div>
                    </div>
                  </div>

                  {/* Interactive SVG Plant Mimic Canvas */}
                  <HmiMimicCanvas
                    tags={snapshot.tags}
                    alarms={snapshot.alarms}
                    mimicNodes={snapshot.mimicNodes}
                    canWrite={capabilities.canWriteSetpointOrControl}
                    canEditLayout={capabilities.canEditMimicLayout}
                    onSelectControlTag={handleOpenControl}
                    onMoveNode={handleMoveMimicNode}
                  />

                  {/* Built-in Live PLC Process Simulator */}
                  <SimulatorPanel
                    simulator={snapshot.simulator}
                    canControl={capabilities.canControlSimulator}
                    onUpdate={handleUpdateSimulator}
                  />
                </div>
              )}

              {activeTab === 'alarms' && (
                <AlarmConsoleView
                  alarms={snapshot.alarms}
                  alarmRules={snapshot.alarmRules}
                  canAcknowledge={capabilities.canAcknowledgeAlarm}
                  canConfigureRules={capabilities.canConfigurePlcsAndAlarms}
                  onAcknowledge={handleAckAlarm}
                  onAcknowledgeAll={handleAckAllAlarms}
                  onUpdateRule={handleUpdateAlarmRule}
                />
              )}

              {activeTab === 'tags' && (
                <TagDatabaseView
                  tags={snapshot.tags}
                  plcs={snapshot.plcs}
                  canConfigure={capabilities.canConfigureTagsAndScaling}
                  canWrite={capabilities.canWriteSetpointOrControl}
                  onUpdateTag={handleUpdateTag}
                  onCreateTag={handleCreateTag}
                  onSelectControlTag={handleOpenControl}
                />
              )}

              {activeTab === 'plcs' && (
                <PlcRegistryView
                  plcs={snapshot.plcs}
                  tagCountsByPlc={tagCountsByPlc}
                  canConfigure={capabilities.canConfigurePlcsAndAlarms}
                  onUpsertPlc={handleUpsertPlc}
                />
              )}

              {activeTab === 'historian' && (
                <HistorianView tags={snapshot.tags} onExportCsv={handleExportCsv} />
              )}

              {activeTab === 'audit' && (
                <AuditLogView
                  auditLogs={snapshot.auditLogs}
                  onExportShiftPdf={handleExportPdf}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Two-Step Safety Control Command Dialog */}
      <ControlCommandModal
        tag={controlTarget?.tag ?? null}
        equipmentLabel={controlTarget?.label ?? ''}
        onClose={() => setControlTarget(null)}
        onConfirm={handleConfirmCommand}
      />

      {/* RBAC Sign-In & Role Switcher Modal */}
      <AuthRoleModal
        open={authModalOpen}
        currentUser={currentUser}
        onClose={() => setAuthModalOpen(false)}
        onSelectUser={(user) => {
          setCurrentUser(user);
          showToast('success', `Active session switched to ${user.name} (${user.role}).`);
        }}
      />
    </div>
  );
}

export default App;
