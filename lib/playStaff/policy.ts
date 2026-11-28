import reviewed from '@/config/play-staff-policy.json';
import { ALL_MODULES, type ModuleKey } from '@/types/modules';

// Only operations with a server implementation and a matching mobile surface
// can enter a reviewed manifest. Everything else is denied by construction.
export const playCapabilities = ['portfolio.read', 'chit.records.read'] as const;
export type PlayCapability = typeof playCapabilities[number];

export function isPlayCapability(value: unknown): value is PlayCapability {
  return playCapabilities.some((capability) => capability === value);
}

export function supportsPlayCapability(appType: ModuleKey, capability: PlayCapability) {
  return capability === (appType === 'chitfunds' ? 'chit.records.read' : 'portfolio.read');
}

export function isPlayStaffRole(role: string): role is 'agent' | 'admin' | 'superadmin' {
  return role === 'agent' || role === 'admin' || role === 'superadmin';
}

export function compilePlayPolicy(input: {
  version: string;
  approvalEvidence: unknown;
  capabilities: Record<string, unknown>;
}) {
  const evidence = input.approvalEvidence;
  if (!/^play-staff-v[1-9]\d*$/.test(input.version) ||
      Object.keys(input.capabilities).length !== ALL_MODULES.length ||
      ALL_MODULES.some((appType) => !Array.isArray(input.capabilities[appType]))) {
    throw new Error('Invalid Play staff policy');
  }
  const capabilities = new Map<ModuleKey, PlayCapability[]>();
  for (const appType of ALL_MODULES) {
    const approved = input.capabilities[appType];
    if (!Array.isArray(approved)) throw new Error('Invalid Play capability list');
    const known = approved.filter(isPlayCapability);
    if (known.length !== approved.length || new Set(known).size !== known.length ||
        known.some((capability) => !supportsPlayCapability(appType, capability))) {
      throw new Error(`Invalid Play capability for ${appType}`);
    }
    if (known.length) capabilities.set(appType, known);
  }
  if (capabilities.size && (typeof evidence !== 'string' || !evidence.trim())) {
    throw new Error('Play capabilities require approval evidence');
  }
  return { version: input.version, evidence, capabilities };
}

export const playPolicy = compilePlayPolicy(reviewed);

export function effectivePlayCapabilities(
  appType: ModuleKey,
  role: string,
  verified: readonly PlayCapability[],
  ceiling: ReadonlyMap<ModuleKey, readonly PlayCapability[]> = playPolicy.capabilities,
) {
  if (!isPlayStaffRole(role) || (role === 'agent' && appType === 'chitfunds')) return [];
  return (ceiling.get(appType) ?? []).filter((capability) => verified.includes(capability));
}
