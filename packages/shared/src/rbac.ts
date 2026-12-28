import type { UserRole } from './types';

export interface RoleCapabilities {
  canViewHmi: boolean;
  canAcknowledgeAlarm: boolean;
  canWriteSetpointOrControl: boolean;
  canConfigureTagsAndScaling: boolean;
  canConfigurePlcsAndAlarms: boolean;
  canEditMimicLayout: boolean;
  canControlSimulator: boolean;
  canExportReports: boolean;
  canManageUsers: boolean;
}

export const ROLE_CAPABILITIES: Record<UserRole, RoleCapabilities> = {
  ADMIN: {
    canViewHmi: true,
    canAcknowledgeAlarm: true,
    canWriteSetpointOrControl: true,
    canConfigureTagsAndScaling: true,
    canConfigurePlcsAndAlarms: true,
    canEditMimicLayout: true,
    canControlSimulator: true,
    canExportReports: true,
    canManageUsers: true,
  },
  CONTROL_OPERATOR: {
    canViewHmi: true,
    canAcknowledgeAlarm: true,
    canWriteSetpointOrControl: true,
    canConfigureTagsAndScaling: false, // Locked per RBAC specification
    canConfigurePlcsAndAlarms: false,  // Locked per RBAC specification
    canEditMimicLayout: false,
    canControlSimulator: true,
    canExportReports: true,
    canManageUsers: false,
  },
  AUTOMATION_ENGINEER: {
    canViewHmi: true,
    canAcknowledgeAlarm: true,
    canWriteSetpointOrControl: true,
    canConfigureTagsAndScaling: true,
    canConfigurePlcsAndAlarms: true,
    canEditMimicLayout: true,
    canControlSimulator: true,
    canExportReports: true,
    canManageUsers: false,
  },
  AUDITOR: {
    canViewHmi: true,
    canAcknowledgeAlarm: false,
    canWriteSetpointOrControl: false,
    canConfigureTagsAndScaling: false,
    canConfigurePlcsAndAlarms: false,
    canEditMimicLayout: false,
    canControlSimulator: false,
    canExportReports: true,
    canManageUsers: false,
  },
};

export function getRoleCapabilities(role: UserRole): RoleCapabilities {
  return ROLE_CAPABILITIES[role];
}

export function hasCapability(role: UserRole, capability: keyof RoleCapabilities): boolean {
  return ROLE_CAPABILITIES[role][capability];
}

export const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: 'Plant Administrator',
  CONTROL_OPERATOR: 'Control Room Operator',
  AUTOMATION_ENGINEER: 'Automation Engineer',
  AUDITOR: 'Compliance Auditor',
};
