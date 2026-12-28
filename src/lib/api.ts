import type {
  AlarmFloodAnalytics,
  AlarmRule,
  FacilitySnapshot,
  HistorianSample,
  IndustrialTag,
  PlcDevice,
  ScadaUser,
  SimulatorScenario,
} from '../../packages/shared/src/types';

export interface PublicFacilityPayload {
  facilityCode: string;
  facilityName: string;
  site: string;
  readOnly: true;
  updatedAt: string;
  plcs: Array<{
    id: string;
    code: string;
    name: string;
    protocol: string;
    line: string;
    status: 'ONLINE' | 'TIMEOUT' | 'FAULT';
    latencyMs: number;
  }>;
  tags: Array<{
    id: string;
    tagName: string;
    description: string;
    unit: string;
    dataType: string;
    currentEng: number;
    engMin: number;
    engMax: number;
    quality: string;
    area: string;
    decimals: number;
  }>;
  activeAlarms: FacilitySnapshot['alarms'];
  mimicNodes: FacilitySnapshot['mimicNodes'];
  simulator: {
    running: boolean;
    activeScenario: SimulatorScenario;
    lastTickAt: string;
  };
}

function buildHeaders(user?: ScadaUser | null): HeadersInit {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (user) {
    headers['x-scada-user'] = user.email;
    headers['x-scada-role'] = user.role;
  }
  return headers;
}

async function parseJson<T>(res: Response): Promise<T> {
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function loginScadaUser(email: string, password: string): Promise<ScadaUser> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const data = await parseJson<{ user: ScadaUser }>(res);
  return data.user;
}

export async function fetchSnapshot(): Promise<FacilitySnapshot> {
  const res = await fetch('/api/snapshot');
  return parseJson<FacilitySnapshot>(res);
}

export async function fetchPublicMimic(facilityCode: string): Promise<PublicFacilityPayload> {
  const res = await fetch(`/api/public/mimic/${encodeURIComponent(facilityCode)}`);
  return parseJson<PublicFacilityPayload>(res);
}

export async function sendTagCommand(
  user: ScadaUser,
  tagId: string,
  value: number,
  reason: string
): Promise<IndustrialTag> {
  const res = await fetch(`/api/tags/${encodeURIComponent(tagId)}/command`, {
    method: 'POST',
    headers: buildHeaders(user),
    body: JSON.stringify({ value, reason }),
  });
  const data = await parseJson<{ tag: IndustrialTag }>(res);
  return data.tag;
}

export async function updateTagConfiguration(
  user: ScadaUser,
  tagId: string,
  patch: Partial<IndustrialTag>
): Promise<IndustrialTag> {
  const res = await fetch(`/api/tags/${encodeURIComponent(tagId)}`, {
    method: 'PATCH',
    headers: buildHeaders(user),
    body: JSON.stringify(patch),
  });
  const data = await parseJson<{ tag: IndustrialTag }>(res);
  return data.tag;
}

export async function createIndustrialTag(
  user: ScadaUser,
  payload: {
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
): Promise<IndustrialTag> {
  const res = await fetch('/api/tags', {
    method: 'POST',
    headers: buildHeaders(user),
    body: JSON.stringify(payload),
  });
  const data = await parseJson<{ tag: IndustrialTag }>(res);
  return data.tag;
}

export async function upsertPlcDevice(
  user: ScadaUser,
  payload: Partial<PlcDevice>
): Promise<PlcDevice> {
  const res = await fetch('/api/plcs', {
    method: 'POST',
    headers: buildHeaders(user),
    body: JSON.stringify(payload),
  });
  const data = await parseJson<{ plc: PlcDevice }>(res);
  return data.plc;
}

export async function acknowledgeAlarm(
  user: ScadaUser,
  alarmId: string,
  note?: string
): Promise<void> {
  const res = await fetch(`/api/alarms/${encodeURIComponent(alarmId)}/ack`, {
    method: 'POST',
    headers: buildHeaders(user),
    body: JSON.stringify({ note }),
  });
  await parseJson(res);
}

export async function acknowledgeAllAlarms(user: ScadaUser, note?: string): Promise<number> {
  const res = await fetch('/api/alarms/ack-all', {
    method: 'POST',
    headers: buildHeaders(user),
    body: JSON.stringify({ note }),
  });
  const data = await parseJson<{ count: number }>(res);
  return data.count;
}

export async function updateAlarmRule(
  user: ScadaUser,
  ruleId: string,
  patch: Partial<AlarmRule>
): Promise<AlarmRule> {
  const res = await fetch(`/api/alarm-rules/${encodeURIComponent(ruleId)}`, {
    method: 'PATCH',
    headers: buildHeaders(user),
    body: JSON.stringify(patch),
  });
  const data = await parseJson<{ rule: AlarmRule }>(res);
  return data.rule;
}

export async function fetchAlarmAnalytics(): Promise<AlarmFloodAnalytics> {
  const res = await fetch('/api/alarms/analytics');
  return parseJson<AlarmFloodAnalytics>(res);
}

export async function updateSimulatorControl(
  user: ScadaUser,
  patch: { running?: boolean; speedMultiplier?: number; activeScenario?: SimulatorScenario }
): Promise<void> {
  const res = await fetch('/api/simulator', {
    method: 'POST',
    headers: buildHeaders(user),
    body: JSON.stringify(patch),
  });
  await parseJson(res);
}

export async function updateMimicNodePosition(
  user: ScadaUser,
  nodeId: string,
  x: number,
  y: number
): Promise<void> {
  const res = await fetch(`/api/mimic/nodes/${encodeURIComponent(nodeId)}`, {
    method: 'PATCH',
    headers: buildHeaders(user),
    body: JSON.stringify({ x, y }),
  });
  await parseJson(res);
}

export async function fetchHistorianSamples(
  tagIds: string[],
  hours: number
): Promise<HistorianSample[]> {
  const params = new URLSearchParams();
  if (tagIds.length > 0) params.set('tags', tagIds.join(','));
  params.set('hours', String(hours));
  const res = await fetch(`/api/historian?${params.toString()}`);
  const data = await parseJson<{ samples: HistorianSample[] }>(res);
  return data.samples;
}

export async function downloadShiftPdfReport(user: ScadaUser): Promise<void> {
  const res = await fetch('/api/reports/shift-pdf', {
    headers: {
      'x-scada-user': user.email,
      'x-scada-role': user.role,
    },
  });
  if (!res.ok) throw new Error('Failed to generate Shift SCADA PDF report.');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `shift-scada-audit-${new Date().toISOString().slice(0, 10)}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export async function downloadHistorianCsv(
  user: ScadaUser,
  tagIds: string[],
  hours: number
): Promise<void> {
  const params = new URLSearchParams();
  if (tagIds.length > 0) params.set('tags', tagIds.join(','));
  params.set('hours', String(hours));
  const res = await fetch(`/api/historian/export?${params.toString()}`, {
    headers: {
      'x-scada-user': user.email,
      'x-scada-role': user.role,
    },
  });
  if (!res.ok) throw new Error('Failed to export historian CSV.');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `scada-historian-${hours}h.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
