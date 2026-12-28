export type ProtocolType = 'MODBUS_TCP' | 'OPC_UA' | 'MQTT_SPARKPLUG_B' | 'HTTP_WEBHOOK';

export type HeartbeatStatus = 'ONLINE' | 'TIMEOUT' | 'FAULT';

export type TagDataType = 'ANALOG_IN' | 'ANALOG_OUT' | 'DIGITAL_BOOL' | 'INT_COUNTER';

export type TagPermission = 'READ_ONLY' | 'READ_WRITE';

export type TagQuality = 'GOOD' | 'UNCERTAIN' | 'BAD_RANGE' | 'COMM_FAIL';

export type AlarmCondition = 'HI_HI' | 'HI' | 'LO' | 'LO_LO' | 'STATE_FAULT';

export type AlarmPriority = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export type AlarmLifecycleState = 'ACTIVE_UNACK' | 'ACTIVE_ACK' | 'CLEARED';

export type UserRole = 'ADMIN' | 'CONTROL_OPERATOR' | 'AUTOMATION_ENGINEER' | 'AUDITOR';

export type SimulatorScenario =
  | 'NOMINAL'
  | 'TANK_FILL_SURGE'
  | 'PUMP_CAVITATION'
  | 'REACTOR_OVERHEAT'
  | 'VALVE_STUCK_CLOSED';

export interface PlcDevice {
  id: string;
  code: string;
  name: string;
  protocol: ProtocolType;
  endpoint: string;
  site: string;
  line: string;
  pollingIntervalMs: number;
  status: HeartbeatStatus;
  lastHeartbeatAt: string;
  latencyMs: number;
  firmwareVersion: string;
  enabled: boolean;
}

export interface ScalingConfig {
  rawMin: number;
  rawMax: number;
  engMin: number;
  engMax: number;
  decimals?: number;
}

export interface IndustrialTag {
  id: string;
  tagName: string;
  description: string;
  plcId: string;
  registerAddress: string;
  dataType: TagDataType;
  unit: string;
  rawMin: number;
  rawMax: number;
  engMin: number;
  engMax: number;
  deadband: number;
  permission: TagPermission;
  currentRaw: number;
  currentEng: number;
  quality: TagQuality;
  updatedAt: string;
  area: string;
  decimals: number;
  setpointMin?: number;
  setpointMax?: number;
}

export interface AlarmRule {
  id: string;
  tagId: string;
  tagName: string;
  area: string;
  condition: AlarmCondition;
  priority: AlarmPriority;
  threshold: number;
  deadband: number;
  unit: string;
  message: string;
  enabled: boolean;
}

export interface AlarmEvent {
  id: string;
  ruleId: string;
  tagId: string;
  tagName: string;
  area: string;
  condition: AlarmCondition;
  priority: AlarmPriority;
  state: AlarmLifecycleState;
  message: string;
  triggerValue: number;
  threshold: number;
  unit: string;
  activatedAt: string;
  acknowledgedAt?: string;
  acknowledgedBy?: string;
  ackNote?: string;
  clearedAt?: string;
}

export interface HistorianSample {
  timestamp: string;
  tagId: string;
  tagName: string;
  rawValue: number;
  engValue: number;
  quality: TagQuality;
}

export interface ScadaUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  facilityCode: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorEmail: string;
  actorName: string;
  actorRole: UserRole;
  action:
    | 'SETPOINT_WRITE'
    | 'EQUIPMENT_COMMAND'
    | 'ALARM_ACK'
    | 'TAG_CONFIG_UPDATE'
    | 'PLC_CONFIG_UPDATE'
    | 'ALARM_RULE_UPDATE'
    | 'SIMULATOR_SCENARIO'
    | 'MIMIC_LAYOUT_UPDATE'
    | 'REPORT_EXPORT';
  targetType: 'TAG' | 'PLC' | 'ALARM' | 'SIMULATOR' | 'MIMIC' | 'REPORT';
  targetId: string;
  previousValue: string;
  newValue: string;
  reason: string;
  facilityCode: string;
}

export interface MimicNode {
  id: string;
  label: string;
  subtitle: string;
  kind: 'TANK' | 'PUMP' | 'VALVE' | 'REACTOR' | 'GAUGE';
  x: number;
  y: number;
  primaryTagId: string;
  secondaryTagId?: string;
  statusTagId?: string;
  faultTagId?: string;
  commandTagId?: string;
}

export interface SimulatorState {
  running: boolean;
  speedMultiplier: number;
  activeScenario: SimulatorScenario;
  tickCount: number;
  lastTickAt: string;
}

export interface AlarmFloodBucket {
  bucketLabel: string;
  timestamp: string;
  total: number;
  critical: number;
  high: number;
  medium: number;
  isFlood: boolean;
}

export interface AlarmFloodAnalytics {
  buckets: AlarmFloodBucket[];
  peakPer10Min: number;
  isCurrentlyFlooding: boolean;
  isa18ThresholdPer10Min: number;
  topBadActors: Array<{ tagName: string; count: number; area: string }>;
  priorityCounts: Record<AlarmPriority, number>;
}

export interface FacilitySnapshot {
  facilityCode: string;
  facilityName: string;
  site: string;
  updatedAt: string;
  plcs: PlcDevice[];
  tags: IndustrialTag[];
  alarmRules: AlarmRule[];
  alarms: AlarmEvent[];
  mimicNodes: MimicNode[];
  simulator: SimulatorState;
  auditLogs: AuditLogEntry[];
}
