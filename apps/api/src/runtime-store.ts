import {
  DEFAULT_FACILITY_CODE,
  DEFAULT_FACILITY_NAME,
  DEFAULT_FACILITY_SITE,
  SEED_USERS,
  acknowledgeAlarmEvent,
  computeAlarmFloodAnalytics,
  createInitialSimulatorState,
  createSeedAlarmRules,
  createSeedAlarms,
  createSeedAuditLogs,
  createSeedHistorian24h,
  createSeedMimicNodes,
  createSeedPlcs,
  createSeedTags,
  exceedsDeadband,
  hasCapability,
  scaleEngineeringToRaw,
  scaleRawToEngineering,
  stepProcessSimulation,
} from '../../../packages/shared/src/index';
import type {
  AlarmEvent,
  AlarmRule,
  AuditLogEntry,
  FacilitySnapshot,
  HistorianSample,
  IndustrialTag,
  MimicNode,
  PlcDevice,
  ScadaUser,
  SimulatorScenario,
  SimulatorState,
} from '../../../packages/shared/src/types';

type SseListener = (snapshot: FacilitySnapshot) => void;

export class ScadaRuntimeStore {
  private plcs: PlcDevice[];
  private tags: IndustrialTag[];
  private alarmRules: AlarmRule[];
  private alarms: AlarmEvent[];
  private historian: HistorianSample[];
  private mimicNodes: MimicNode[];
  private auditLogs: AuditLogEntry[];
  private simulator: SimulatorState;
  private listeners = new Set<SseListener>();
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private lastStoredTagValues = new Map<string, number>();

  constructor() {
    const nowIso = new Date().toISOString();
    this.plcs = createSeedPlcs(nowIso);
    this.tags = createSeedTags(nowIso);
    this.alarmRules = createSeedAlarmRules();
    this.alarms = createSeedAlarms();
    this.historian = createSeedHistorian24h(this.tags);
    this.mimicNodes = createSeedMimicNodes();
    this.auditLogs = createSeedAuditLogs();
    this.simulator = createInitialSimulatorState(nowIso);

    for (const tag of this.tags) {
      this.lastStoredTagValues.set(tag.id, tag.currentEng);
    }

    this.startPollingLoop();
  }

  private startPollingLoop() {
    if (this.tickTimer) return;
    this.tickTimer = setInterval(() => {
      if (!this.simulator.running) return;
      this.tickSimulation();
    }, 1000);
  }

  public stopPollingLoop() {
    if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }

  public tickSimulation() {
    const result = stepProcessSimulation({
      tags: this.tags,
      alarmRules: this.alarmRules,
      alarms: this.alarms,
      plcs: this.plcs,
      simulator: this.simulator,
    });

    this.tags = result.tags;
    this.alarms = result.alarms;
    this.plcs = result.plcs;
    this.simulator = result.simulator;

    // Record deadband-filtered changes into historian
    const nowIso = this.simulator.lastTickAt;
    for (const tag of this.tags) {
      if (tag.dataType !== 'ANALOG_IN' && tag.dataType !== 'ANALOG_OUT') continue;
      const last = this.lastStoredTagValues.get(tag.id);
      if (last === undefined || exceedsDeadband(last, tag.currentEng, tag.deadband)) {
        this.lastStoredTagValues.set(tag.id, tag.currentEng);
        this.historian.push({
          timestamp: nowIso,
          tagId: tag.id,
          tagName: tag.tagName,
          rawValue: tag.currentRaw,
          engValue: tag.currentEng,
          quality: tag.quality,
        });
      }
    }

    // Keep historian bounded (24h seed + live buffer)
    if (this.historian.length > 8500) {
      this.historian = this.historian.slice(this.historian.length - 8000);
    }

    this.broadcast();
  }

  public subscribe(listener: SseListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private broadcast() {
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  public getSnapshot(): FacilitySnapshot {
    return {
      facilityCode: DEFAULT_FACILITY_CODE,
      facilityName: DEFAULT_FACILITY_NAME,
      site: DEFAULT_FACILITY_SITE,
      updatedAt: new Date().toISOString(),
      plcs: this.plcs,
      tags: this.tags,
      alarmRules: this.alarmRules,
      alarms: this.alarms,
      mimicNodes: this.mimicNodes,
      simulator: this.simulator,
      auditLogs: this.auditLogs,
    };
  }

  /**
   * Public read-only projection for /mimic/:facilityCode (strips audit logs and admin config).
   */
  public getPublicFacilitySnapshot(facilityCode: string) {
    if (facilityCode.toUpperCase() !== DEFAULT_FACILITY_CODE) {
      return null;
    }
    return {
      facilityCode: DEFAULT_FACILITY_CODE,
      facilityName: DEFAULT_FACILITY_NAME,
      site: DEFAULT_FACILITY_SITE,
      readOnly: true,
      updatedAt: new Date().toISOString(),
      plcs: this.plcs.map((p) => ({
        id: p.id,
        code: p.code,
        name: p.name,
        protocol: p.protocol,
        line: p.line,
        status: p.status,
        latencyMs: p.latencyMs,
      })),
      tags: this.tags.map((t) => ({
        id: t.id,
        tagName: t.tagName,
        description: t.description,
        unit: t.unit,
        dataType: t.dataType,
        currentEng: t.currentEng,
        engMin: t.engMin,
        engMax: t.engMax,
        quality: t.quality,
        area: t.area,
        decimals: t.decimals,
      })),
      activeAlarms: this.alarms.filter((a) => a.state !== 'CLEARED'),
      mimicNodes: this.mimicNodes,
      simulator: {
        running: this.simulator.running,
        activeScenario: this.simulator.activeScenario,
        lastTickAt: this.simulator.lastTickAt,
      },
    };
  }

  public authenticate(email: string, password: string): ScadaUser | null {
    const found = SEED_USERS.find(
      (u) => u.email.toLowerCase() === email.trim().toLowerCase() && u.passwordPlain === password
    );
    if (!found) return null;
    const { passwordPlain: _pwd, ...user } = found;
    return user;
  }

  public getUserByRoleOrEmail(identifier: string): ScadaUser {
    const byEmail = SEED_USERS.find((u) => u.email.toLowerCase() === identifier.toLowerCase());
    if (byEmail) {
      const { passwordPlain: _pwd, ...user } = byEmail;
      return user;
    }
    const byRole = SEED_USERS.find((u) => u.role === identifier);
    if (byRole) {
      const { passwordPlain: _pwd, ...user } = byRole;
      return user;
    }
    const { passwordPlain: _pwd, ...fallback } = SEED_USERS[0];
    return fallback;
  }

  private appendAudit(entry: Omit<AuditLogEntry, 'id' | 'timestamp' | 'facilityCode'>) {
    this.auditLogs.unshift({
      ...entry,
      id: `aud-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      facilityCode: DEFAULT_FACILITY_CODE,
    });
    if (this.auditLogs.length > 500) {
      this.auditLogs = this.auditLogs.slice(0, 500);
    }
  }

  public writeTagCommand(
    actor: ScadaUser,
    tagId: string,
    targetEngValue: number,
    reason: string
  ): { ok: true; tag: IndustrialTag } | { ok: false; error: string; status: number } {
    if (!hasCapability(actor.role, 'canWriteSetpointOrControl')) {
      return {
        ok: false,
        error: `Role ${actor.role} is not authorized to execute process commands or setpoint writes.`,
        status: 403,
      };
    }

    const idx = this.tags.findIndex((t) => t.id === tagId || t.tagName === tagId);
    if (idx === -1) {
      return { ok: false, error: 'Tag not found.', status: 404 };
    }

    const tag = this.tags[idx];
    if (tag.permission !== 'READ_WRITE') {
      return {
        ok: false,
        error: `Tag ${tag.tagName} is READ_ONLY and locked against operator writes.`,
        status: 400,
      };
    }

    const minBound = tag.setpointMin ?? tag.engMin;
    const maxBound = tag.setpointMax ?? tag.engMax;
    if (targetEngValue < minBound || targetEngValue > maxBound) {
      return {
        ok: false,
        error: `Setpoint ${targetEngValue} ${tag.unit} violates safe interlock limits [${minBound} .. ${maxBound} ${tag.unit}].`,
        status: 400,
      };
    }

    const prevStr =
      tag.dataType === 'DIGITAL_BOOL'
        ? tag.currentEng >= 1
          ? 'OPEN / RUN (1)'
          : 'CLOSED / STOP (0)'
        : `${tag.currentEng.toFixed(tag.decimals)} ${tag.unit}`;

    const nowIso = new Date().toISOString();
    let nextTag: IndustrialTag;
    if (tag.dataType === 'DIGITAL_BOOL') {
      const bit = targetEngValue >= 1 ? 1 : 0;
      nextTag = {
        ...tag,
        currentRaw: bit,
        currentEng: bit,
        quality: 'GOOD',
        updatedAt: nowIso,
      };
    } else {
      const raw = scaleEngineeringToRaw(targetEngValue, {
        rawMin: tag.rawMin,
        rawMax: tag.rawMax,
        engMin: tag.engMin,
        engMax: tag.engMax,
      });
      const scaled = scaleRawToEngineering(raw, {
        rawMin: tag.rawMin,
        rawMax: tag.rawMax,
        engMin: tag.engMin,
        engMax: tag.engMax,
        decimals: tag.decimals,
      });
      nextTag = {
        ...tag,
        currentRaw: raw,
        currentEng: scaled.engValue,
        quality: scaled.quality,
        updatedAt: nowIso,
      };
    }

    this.tags[idx] = nextTag;

    const nextStr =
      tag.dataType === 'DIGITAL_BOOL'
        ? nextTag.currentEng >= 1
          ? 'OPEN / RUN (1)'
          : 'CLOSED / STOP (0)'
        : `${nextTag.currentEng.toFixed(tag.decimals)} ${tag.unit}`;

    this.appendAudit({
      actorEmail: actor.email,
      actorName: actor.name,
      actorRole: actor.role,
      action: tag.dataType === 'DIGITAL_BOOL' ? 'EQUIPMENT_COMMAND' : 'SETPOINT_WRITE',
      targetType: 'TAG',
      targetId: tag.tagName,
      previousValue: prevStr,
      newValue: nextStr,
      reason: reason.trim() || 'Two-step HMI operator confirmation',
    });

    this.broadcast();
    return { ok: true, tag: nextTag };
  }

  public acknowledgeAlarm(
    actor: ScadaUser,
    alarmId: string,
    note?: string
  ): { ok: true; alarm: AlarmEvent } | { ok: false; error: string; status: number } {
    if (!hasCapability(actor.role, 'canAcknowledgeAlarm')) {
      return {
        ok: false,
        error: `Role ${actor.role} cannot acknowledge ISA-18.2 alarms.`,
        status: 403,
      };
    }

    const idx = this.alarms.findIndex((a) => a.id === alarmId);
    if (idx === -1) {
      return { ok: false, error: 'Alarm event not found.', status: 404 };
    }

    const prev = this.alarms[idx];
    const updated = acknowledgeAlarmEvent(prev, actor.email, note);
    this.alarms[idx] = updated;

    this.appendAudit({
      actorEmail: actor.email,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'ALARM_ACK',
      targetType: 'ALARM',
      targetId: `${prev.tagName} (${prev.condition})`,
      previousValue: prev.state,
      newValue: updated.state,
      reason: updated.ackNote ?? 'Operator acknowledged alarm',
    });

    this.broadcast();
    return { ok: true, alarm: updated };
  }

  public acknowledgeAllAlarms(
    actor: ScadaUser,
    note?: string
  ): { ok: true; count: number } | { ok: false; error: string; status: number } {
    if (!hasCapability(actor.role, 'canAcknowledgeAlarm')) {
      return {
        ok: false,
        error: `Role ${actor.role} cannot acknowledge ISA-18.2 alarms.`,
        status: 403,
      };
    }

    let count = 0;
    this.alarms = this.alarms.map((alarm) => {
      if (alarm.state === 'ACTIVE_UNACK') {
        count += 1;
        return acknowledgeAlarmEvent(alarm, actor.email, note || 'Batch shift acknowledgment');
      }
      return alarm;
    });

    if (count > 0) {
      this.appendAudit({
        actorEmail: actor.email,
        actorName: actor.name,
        actorRole: actor.role,
        action: 'ALARM_ACK',
        targetType: 'ALARM',
        targetId: `BATCH (${count} Alarms)`,
        previousValue: 'ACTIVE_UNACK',
        newValue: 'ACTIVE_ACK',
        reason: note?.trim() || 'Batch operator acknowledgment from Alarm Console',
      });
      this.broadcast();
    }

    return { ok: true, count };
  }

  public updateTagConfig(
    actor: ScadaUser,
    tagId: string,
    patch: Partial<
      Pick<
        IndustrialTag,
        | 'description'
        | 'registerAddress'
        | 'rawMin'
        | 'rawMax'
        | 'engMin'
        | 'engMax'
        | 'deadband'
        | 'permission'
        | 'unit'
      >
    >
  ): { ok: true; tag: IndustrialTag } | { ok: false; error: string; status: number } {
    if (!hasCapability(actor.role, 'canConfigureTagsAndScaling')) {
      return {
        ok: false,
        error: `Tag scaling and engineering config is locked for role ${actor.role}.`,
        status: 403,
      };
    }

    const idx = this.tags.findIndex((t) => t.id === tagId);
    if (idx === -1) return { ok: false, error: 'Tag not found.', status: 404 };

    const prev = this.tags[idx];
    const next: IndustrialTag = {
      ...prev,
      ...patch,
      updatedAt: new Date().toISOString(),
    };

    // Recompute engineering value immediately using updated decimal.js scaling
    if (next.dataType === 'ANALOG_IN' || next.dataType === 'ANALOG_OUT') {
      const rescaled = scaleRawToEngineering(next.currentRaw, {
        rawMin: next.rawMin,
        rawMax: next.rawMax,
        engMin: next.engMin,
        engMax: next.engMax,
        decimals: next.decimals,
      });
      next.currentEng = rescaled.engValue;
      next.quality = rescaled.quality;
    }

    this.tags[idx] = next;

    this.appendAudit({
      actorEmail: actor.email,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'TAG_CONFIG_UPDATE',
      targetType: 'TAG',
      targetId: next.tagName,
      previousValue: `Raw[${prev.rawMin}..${prev.rawMax}]->Eng[${prev.engMin}..${prev.engMax}] DB:${prev.deadband}`,
      newValue: `Raw[${next.rawMin}..${next.rawMax}]->Eng[${next.engMin}..${next.engMax}] DB:${next.deadband}`,
      reason: 'Updated tag register scaling and deadband configuration',
    });

    this.broadcast();
    return { ok: true, tag: next };
  }

  public createTag(
    actor: ScadaUser,
    input: {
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
    }
  ): { ok: true; tag: IndustrialTag } | { ok: false; error: string; status: number } {
    if (!hasCapability(actor.role, 'canConfigureTagsAndScaling')) {
      return {
        ok: false,
        error: `Tag creation is locked for role ${actor.role}.`,
        status: 403,
      };
    }

    const midRaw = (input.rawMin + input.rawMax) / 2;
    const scaled =
      input.dataType === 'DIGITAL_BOOL' || input.dataType === 'INT_COUNTER'
        ? { engValue: 0, quality: 'GOOD' as const }
        : scaleRawToEngineering(midRaw, {
            rawMin: input.rawMin,
            rawMax: input.rawMax,
            engMin: input.engMin,
            engMax: input.engMax,
            decimals: 2,
          });

    const newTag: IndustrialTag = {
      id: `tag-${Date.now().toString(36)}`,
      ...input,
      decimals: input.dataType === 'DIGITAL_BOOL' || input.dataType === 'INT_COUNTER' ? 0 : 2,
      currentRaw: input.dataType === 'DIGITAL_BOOL' ? 0 : midRaw,
      currentEng: scaled.engValue,
      quality: scaled.quality,
      updatedAt: new Date().toISOString(),
    };

    this.tags.push(newTag);
    this.appendAudit({
      actorEmail: actor.email,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'TAG_CONFIG_UPDATE',
      targetType: 'TAG',
      targetId: newTag.tagName,
      previousValue: 'NONE',
      newValue: `${newTag.dataType} @ ${newTag.registerAddress}`,
      reason: 'Provisioned new I/O tag in SCADA tag database',
    });

    this.broadcast();
    return { ok: true, tag: newTag };
  }

  public upsertPlc(
    actor: ScadaUser,
    plcInput: Partial<PlcDevice> & { id?: string }
  ): { ok: true; plc: PlcDevice } | { ok: false; error: string; status: number } {
    if (!hasCapability(actor.role, 'canConfigurePlcsAndAlarms')) {
      return {
        ok: false,
        error: `PLC/Gateway configuration is locked for role ${actor.role}.`,
        status: 403,
      };
    }

    const nowIso = new Date().toISOString();
    if (plcInput.id) {
      const idx = this.plcs.findIndex((p) => p.id === plcInput.id);
      if (idx === -1) return { ok: false, error: 'PLC device not found.', status: 404 };
      const prev = this.plcs[idx];
      const next: PlcDevice = { ...prev, ...plcInput, lastHeartbeatAt: nowIso };
      this.plcs[idx] = next;
      this.appendAudit({
        actorEmail: actor.email,
        actorName: actor.name,
        actorRole: actor.role,
        action: 'PLC_CONFIG_UPDATE',
        targetType: 'PLC',
        targetId: next.code,
        previousValue: `${prev.endpoint} (${prev.pollingIntervalMs}ms, enabled=${prev.enabled})`,
        newValue: `${next.endpoint} (${next.pollingIntervalMs}ms, enabled=${next.enabled})`,
        reason: 'Updated PLC/RTU gateway registry parameters',
      });
      this.broadcast();
      return { ok: true, plc: next };
    }

    const newPlc: PlcDevice = {
      id: `plc-${Date.now().toString(36)}`,
      code: plcInput.code || `PLC-${this.plcs.length + 1}`,
      name: plcInput.name || 'New Industrial Controller',
      protocol: plcInput.protocol || 'MODBUS_TCP',
      endpoint: plcInput.endpoint || '10.24.10.120:502',
      site: plcInput.site || 'Houston Block 04',
      line: plcInput.line || 'Line 2 · Aux',
      pollingIntervalMs: plcInput.pollingIntervalMs || 1000,
      status: 'ONLINE',
      lastHeartbeatAt: nowIso,
      latencyMs: 14,
      firmwareVersion: plcInput.firmwareVersion || 'V1.0.0',
      enabled: true,
    };

    this.plcs.push(newPlc);
    this.appendAudit({
      actorEmail: actor.email,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'PLC_CONFIG_UPDATE',
      targetType: 'PLC',
      targetId: newPlc.code,
      previousValue: 'NONE',
      newValue: `${newPlc.protocol} @ ${newPlc.endpoint}`,
      reason: 'Registered new PLC/RTU gateway',
    });

    this.broadcast();
    return { ok: true, plc: newPlc };
  }

  public updateAlarmRule(
    actor: ScadaUser,
    ruleId: string,
    patch: Partial<Pick<AlarmRule, 'threshold' | 'deadband' | 'priority' | 'enabled' | 'message'>>
  ): { ok: true; rule: AlarmRule } | { ok: false; error: string; status: number } {
    if (!hasCapability(actor.role, 'canConfigurePlcsAndAlarms')) {
      return {
        ok: false,
        error: `Alarm threshold engineering is locked for role ${actor.role}.`,
        status: 403,
      };
    }
    const idx = this.alarmRules.findIndex((r) => r.id === ruleId);
    if (idx === -1) return { ok: false, error: 'Alarm rule not found.', status: 404 };
    const prev = this.alarmRules[idx];
    const next: AlarmRule = { ...prev, ...patch };
    this.alarmRules[idx] = next;

    this.appendAudit({
      actorEmail: actor.email,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'ALARM_RULE_UPDATE',
      targetType: 'ALARM',
      targetId: `${next.tagName} (${next.condition})`,
      previousValue: `Thr:${prev.threshold} DB:${prev.deadband} Enabled:${prev.enabled}`,
      newValue: `Thr:${next.threshold} DB:${next.deadband} Enabled:${next.enabled}`,
      reason: 'Modified ISA-18.2 alarm threshold rule',
    });

    this.broadcast();
    return { ok: true, rule: next };
  }

  public updateSimulator(
    actor: ScadaUser,
    patch: { running?: boolean; speedMultiplier?: number; activeScenario?: SimulatorScenario }
  ): { ok: true; simulator: SimulatorState } | { ok: false; error: string; status: number } {
    if (!hasCapability(actor.role, 'canControlSimulator')) {
      return {
        ok: false,
        error: `Simulator scenario injection is locked for role ${actor.role}.`,
        status: 403,
      };
    }

    const prevScenario = this.simulator.activeScenario;
    this.simulator = {
      ...this.simulator,
      ...patch,
    };

    if (patch.activeScenario && patch.activeScenario !== prevScenario) {
      // Immediately step 2 ticks so operators see responsive process deviation right away
      this.appendAudit({
        actorEmail: actor.email,
        actorName: actor.name,
        actorRole: actor.role,
        action: 'SIMULATOR_SCENARIO',
        targetType: 'SIMULATOR',
        targetId: 'PLC_PROCESS_SIM',
        previousValue: prevScenario,
        newValue: patch.activeScenario,
        reason: `Switched live PLC process simulator scenario to ${patch.activeScenario}`,
      });
      this.tickSimulation();
      this.tickSimulation();
      return { ok: true, simulator: this.simulator };
    }

    this.broadcast();
    return { ok: true, simulator: this.simulator };
  }

  public updateMimicNodePosition(
    actor: ScadaUser,
    nodeId: string,
    x: number,
    y: number
  ): { ok: true; node: MimicNode } | { ok: false; error: string; status: number } {
    if (!hasCapability(actor.role, 'canEditMimicLayout')) {
      return {
        ok: false,
        error: `Mimic diagram layout builder is locked for role ${actor.role}.`,
        status: 403,
      };
    }
    const idx = this.mimicNodes.findIndex((n) => n.id === nodeId);
    if (idx === -1) return { ok: false, error: 'Mimic node not found.', status: 404 };
    const prev = this.mimicNodes[idx];
    const next = { ...prev, x: Math.round(x), y: Math.round(y) };
    this.mimicNodes[idx] = next;

    this.appendAudit({
      actorEmail: actor.email,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'MIMIC_LAYOUT_UPDATE',
      targetType: 'MIMIC',
      targetId: next.label,
      previousValue: `(${prev.x}, ${prev.y})`,
      newValue: `(${next.x}, ${next.y})`,
      reason: 'Repositioned equipment symbol in HMI Mimic Diagram Builder',
    });

    this.broadcast();
    return { ok: true, node: next };
  }

  public queryHistorian(tagIds: string[], hours: number = 24): HistorianSample[] {
    const cutoff = Date.now() - hours * 3600_000;
    const tagSet = tagIds.length > 0 ? new Set(tagIds) : null;
    return this.historian.filter((s) => {
      if (tagSet && !tagSet.has(s.tagId) && !tagSet.has(s.tagName)) return false;
      return new Date(s.timestamp).getTime() >= cutoff;
    });
  }

  public exportHistorianCsv(tagIds: string[], hours: number = 24): string {
    const rows = this.queryHistorian(tagIds, hours);
    const header = 'timestamp,tag_id,tag_name,raw_value,eng_value,quality';
    const lines = rows.map(
      (r) =>
        `${r.timestamp},${r.tagId},${r.tagName},${r.rawValue},${r.engValue},${r.quality}`
    );
    return [header, ...lines].join('\n');
  }

  public getAlarmAnalytics() {
    return computeAlarmFloodAnalytics(this.alarms);
  }

  public recordReportExport(actor: ScadaUser, format: 'PDF_SHIFT_REPORT' | 'CSV_HISTORIAN') {
    this.appendAudit({
      actorEmail: actor.email,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'REPORT_EXPORT',
      targetType: 'REPORT',
      targetId: format,
      previousValue: '-',
      newValue: 'EXPORTED',
      reason: `Generated ${format} compliance deliverable`,
    });
    this.broadcast();
  }
}

export const scadaRuntime = new ScadaRuntimeStore();
