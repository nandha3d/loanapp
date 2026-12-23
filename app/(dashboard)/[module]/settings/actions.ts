'use server';

import { createTenantBranchFor, updateTenantBranchFor } from '@/lib/branches';
import prisma from '@/lib/db';
import { getDefaultTenantId, setSetting, getUserAppType } from '@/lib/tenant';
import { FEATURE_FLAG_KEYS } from '@/lib/features';
import { AGENT_PRECLOSE_FLAG } from '@/lib/loanPreclosePolicy';
import { LOAN_FUNDING_ALERTS_FLAG } from '@/lib/loanFundingPolicy';
import { canManageAdmins } from '@/lib/roles';
import { revalidatePath } from 'next/cache';
import { hash } from 'bcryptjs';
import { auth } from '@/lib/auth';
import { startTwoFactorSetup, verifyTwoFactorSetup, disableTwoFactor, TwoFactorError } from '@/lib/twoFactor';
import { saveCompanyMfaPolicyInTx, saveStaffMfaOverrideInTx, type StaffMfaOverride } from '@/lib/mfaPolicy';
import { encryptField } from '@/lib/pii';
import { getActiveBranchId, getBranchEnabledModules, branchScopeWhere } from '@/lib/branch';
import { findUserUniqueConflicts } from '@/lib/userUniqueness';
import { storeTenantUpload } from '@/lib/fileUpload';
import {
  RouteError,
  createManagedRoute,
  deleteManagedRoute,
  assignManagedRouteAgent,
  removeManagedRouteAgent,
  setManagedPrimaryAgent,
} from '@/lib/routes/service';
import { createPackage, deletePackage, updatePackage, PackageError } from '@/lib/packages/service';
import { saveManagedNotificationTemplate, TemplateError } from '@/lib/notify/templates';
import { importCustomers as importCustomerRows } from '@/lib/imports/customers';

async function settingsManagerActor() {
  const session = await auth();
  const role = (session?.user as { role?: string })?.role ?? '';
  if (!session?.user?.id || !['admin', 'superadmin', 'developer'].includes(role)) return null;
  return {
    tenantId: await getDefaultTenantId(),
    appType: await getUserAppType(),
    branchId: await getActiveBranchId(),
    userId: session.user.id,
    role,
  };
}

function managedRouteFailure(error: unknown) {
  return { success: false, error: error instanceof RouteError ? error.message : 'Route operation failed' };
}

function packageFailure(error: unknown) {
  return { success: false, error: error instanceof PackageError ? error.message : 'Package operation failed' };
}

export async function saveUpiQrCode(formData: FormData) {
  const session = await auth();
  const role = (session?.user as any)?.role;
  const userId = session?.user?.id;
  if (!userId || !['admin', 'superadmin', 'developer'].includes(role)) {
    return { success: false, error: 'Unauthorized' };
  }

  const tenantId = await getDefaultTenantId();
  const qrFile = formData.get('upiQrCode') as File | null;
  const upiId = formData.get('upiId') as string || '';

  // Save UPI ID setting
  if (upiId) {
    await setSetting(tenantId, 'upi_id', upiId, 'payment');
  }

  // Save Receipt PDF Active setting
  const receiptPdfActive = formData.get('receipt_pdf_active') === 'true' ? 'true' : 'false';
  await setSetting(tenantId, 'receipt_pdf_active', receiptPdfActive, 'payment');

  // Manual UPI verification (default off — UPI auto-verifies and credits the
  // account at collection time; on = admin reviews each UPI payment by hand).
  const upiManualVerification = formData.get('upi_manual_verification') === 'true' ? 'true' : 'false';
  await setSetting(tenantId, 'upi_manual_verification', upiManualVerification, 'payment');

  // Save QR code image
  if (qrFile && qrFile.size > 0) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(qrFile.type)) {
      return { success: false, error: 'UPI QR code must be a JPEG, PNG, or WebP image' };
    }

    try {
      const stored = await storeTenantUpload({
        tenantId,
        mimeType: qrFile.type,
        buffer: Buffer.from(await qrFile.arrayBuffer()),
        scopes: ['settings'],
        prefix: 'upi_qr',
      });
      await setSetting(tenantId, 'upi_qr_url', stored.url, 'payment');
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unable to save UPI QR code',
      };
    }
  }

  revalidatePath('/settings');
  return { success: true };
}

export async function saveSystemSettings(formData: FormData) {
  const session = await auth();
  const role = (session?.user as any)?.role;
  const userId = session?.user?.id;
  if (!userId || !['admin', 'superadmin', 'developer'].includes(role)) {
    return { success: false, error: 'Unauthorized' };
  }
  const tenantId = await getDefaultTenantId();
  const entries = Array.from(formData.entries());
  const saved: Record<string, string> = {};
  
  for (const [key, value] of entries) {
    if (key.startsWith('$')) continue; // Skip Next.js internal fields
    await setSetting(tenantId, key, value.toString(), 'system');
    saved[key] = value.toString();
  }

  await prisma.auditLog.create({
    data: {
      tenantId,
      userId,
      action: 'update',
      entityType: 'settings',
      newValue: JSON.stringify({ category: 'system', changes: saved }),
    },
  });

  revalidatePath('/settings');
  return { success: true };
}

/**
 * Per-tenant feature opt-ins (lib/features.ts). Superadmin-only: these change
 * which products the tenant can originate, unlike the routine system settings a
 * branch admin edits. Written through setSetting so the tenant settings cache
 * invalidates immediately — a flag flipped directly in the DB needs an app
 * restart to take effect.
 */
export async function saveFeatureFlags(formData: FormData) {
  const session = await auth();
  const role = (session?.user as any)?.role;
  const userId = session?.user?.id;
  if (!userId || !['superadmin', 'developer'].includes(role)) {
    return { success: false, error: 'Unauthorized. Super Admin only.' };
  }
  const tenantId = await getDefaultTenantId();
  const saved: Record<string, string> = {};

  const featureAppType = await getUserAppType();
  for (const key of FEATURE_FLAG_KEYS) {
    if ((key === AGENT_PRECLOSE_FLAG || key === LOAN_FUNDING_ALERTS_FLAG) && featureAppType !== 'microlending') continue;
    const value = formData.get(key) === 'on' || formData.get(key) === 'true' ? '1' : '0';
    await setSetting(tenantId, key, value, 'features');
    saved[key] = value;
  }

  await prisma.auditLog.create({
    data: {
      tenantId,
      userId,
      action: 'update',
      entityType: 'settings',
      newValue: JSON.stringify({ category: 'features', changes: saved }),
    },
  });

  revalidatePath('/settings');
  return { success: true };
}

export async function savePenaltySettings(formData: FormData) {
  const session = await auth();
  const role = (session?.user as any)?.role;
  const userId = session?.user?.id;
  if (!userId || !['admin', 'superadmin', 'developer'].includes(role)) {
    return { success: false, error: 'Unauthorized' };
  }
  const tenantId = await getDefaultTenantId();
  const fields = {
    default_penalty_per_day: formData.get('default_penalty_per_day') as string,
    penalty_grace_period: formData.get('penalty_grace_period') as string,
    penalty_max_cap: formData.get('penalty_max_cap') as string,
  };
  
  for (const [key, value] of Object.entries(fields)) {
    await setSetting(tenantId, key, value, 'penalty');
  }

  await prisma.auditLog.create({
    data: {
      tenantId,
      userId,
      action: 'update',
      entityType: 'settings',
      newValue: JSON.stringify({ category: 'penalty', changes: fields }),
    },
  });
  
  revalidatePath('/settings');
  return { success: true };
}

export async function createRoute(formData: FormData) {
  const actor = await settingsManagerActor();
  if (!actor) return { success: false, error: 'Unauthorized' };
  try {
    const route = await createManagedRoute(actor, {
      name: String(formData.get('name') ?? ''),
      primaryAgentId: String(formData.get('primaryAgentId') ?? '') || null,
      sharedAgentIds: formData.getAll('agentIds').map(String),
    });
    revalidatePath('/settings');
    return { success: true, route };
  } catch (error) { return managedRouteFailure(error); }
}

export async function deleteRoute(id: string) {
  const actor = await settingsManagerActor();
  if (!actor) return { success: false, error: 'Unauthorized' };
  try {
    await deleteManagedRoute(actor, id);
    revalidatePath('/settings');
    return { success: true };
  } catch (error) { return managedRouteFailure(error); }
}

export async function createLoanPackage(formData: FormData) {
  const actor = await settingsManagerActor();
  if (!actor) return { success: false, error: 'Unauthorized' };
  try {
    const input = Object.fromEntries(formData.entries());
    await createPackage(actor, input);
    revalidatePath('/settings');
    return { success: true };
  } catch (error) { return packageFailure(error); }
}

/** SET-06: the Edit button — same service mobile's PATCH /packages/:id uses. */
export async function updateLoanPackage(id: string, formData: FormData) {
  const actor = await settingsManagerActor();
  if (!actor) return { success: false, error: 'Unauthorized' };
  try {
    await updatePackage(actor, id, Object.fromEntries(formData.entries()));
    revalidatePath('/settings');
    return { success: true };
  } catch (error) { return packageFailure(error); }
}

export async function deleteLoanPackage(id: string) {
  const actor = await settingsManagerActor();
  if (!actor) return { success: false, error: 'Unauthorized' };
  try {
    await deletePackage(actor, id);
    revalidatePath('/settings');
    return { success: true };
  } catch (error) { return packageFailure(error); }
}

export async function createUser(formData: FormData) {
  const session = await auth();
  const role = (session?.user as any)?.role;
  const actorId = session?.user?.id;
  if (!actorId || !['admin', 'superadmin', 'developer'].includes(role)) {
    return { success: false, error: 'Unauthorized' };
  }
  // Agents can only be created by admins/superadmins — prevent privilege escalation
  const requestedRole = formData.get('role') as string;
  if (requestedRole === 'superadmin' && role !== 'superadmin' && role !== 'developer') {
    return { success: false, error: 'Only a superadmin can create superadmin accounts' };
  }
  if (requestedRole === 'developer' && role !== 'developer') {
    return { success: false, error: 'Only a developer can create developer accounts' };
  }
  // A plain admin creating a peer admin was an escalation route: the new account
  // carried the same rights with nobody able to constrain it. Minting an admin
  // now requires primary-admin rank or above.
  if (
    requestedRole === 'admin' &&
    !canManageAdmins({ role, isPrimaryAdmin: (session?.user as any)?.isPrimaryAdmin })
  ) {
    return { success: false, error: 'Only a Primary Admin or Super Admin can create admin accounts' };
  }
  const tenantId = await getDefaultTenantId();
  const appType = await getUserAppType();
  const phone = ((formData.get('phone') as string) || '').trim();
  const username = ((formData.get('username') as string) || phone).trim().toLowerCase();
  const email = ((formData.get('email') as string) || '').trim().toLowerCase() || null;
  if (!username || !phone) {
    return { success: false, error: 'Username and phone are required' };
  }
  const conflicts = await findUserUniqueConflicts({ username, phone, email: email || undefined });
  if (conflicts.length > 0) return { success: false, error: conflicts[0].message };
  const passwordHash = await hash(formData.get('password') as string, 12);
  
  // For admin users, assign the currently active branchId
  let adminBranchId: string | null = null;
  if (requestedRole === 'admin') {
    adminBranchId = await getActiveBranchId();
    if (!adminBranchId) {
      return { success: false, error: 'No active branch found. Cannot create admin without branch assignment.' };
    }
  }
  
  const newUser = await prisma.user.create({
    data: {
      tenantId,
      name: formData.get('name') as string,
      phone,
      email,
      username,
      role: requestedRole,
      appType: appType,
      passwordHash,
      status: 'active',
      branchId: adminBranchId,
    }
  });

  // For admin users, create UserBranchModule with the branch's enabled modules
  if (requestedRole === 'admin' && adminBranchId) {
    const branchModules = await getBranchEnabledModules(adminBranchId);
    await prisma.userBranchModule.create({
      data: {
        userId: newUser.id,
        branchId: adminBranchId,
        enabledModules: JSON.stringify(branchModules),
      },
    });
  }

  await prisma.auditLog.create({
    data: {
      tenantId,
      userId: actorId,
      action: 'create',
      entityType: 'user',
      entityId: newUser.id,
      newValue: JSON.stringify({ name: newUser.name, username: newUser.username, role: newUser.role, branchId: adminBranchId }),
    },
  });
  
  revalidatePath('/settings');
  return { success: true, user: newUser };
}

export async function assignAgentToRoute(routeId: string, agentId: string) {
  const actor = await settingsManagerActor();
  if (!actor) return { success: false, error: 'Unauthorized' };
  try {
    await assignManagedRouteAgent(actor, routeId, agentId);
    revalidatePath('/settings');
    return { success: true };
  } catch (error) { return managedRouteFailure(error); }
}

export async function setPrimaryAgent(routeId: string, agentId: string | null) {
  const actor = await settingsManagerActor();
  if (!actor) return { success: false, error: 'Unauthorized' };
  try {
    await setManagedPrimaryAgent(actor, routeId, agentId);
    revalidatePath('/settings');
    return { success: true };
  } catch (error) { return managedRouteFailure(error); }
}

export async function removeAgentFromRoute(routeId: string, agentId: string) {
  const actor = await settingsManagerActor();
  if (!actor) return { success: false, error: 'Unauthorized' };
  try {
    await removeManagedRouteAgent(actor, routeId, agentId);
    revalidatePath('/settings');
    return { success: true };
  } catch (error) { return managedRouteFailure(error); }
}

export async function updateLanguage(lang: string) {
  const valid = ['en', 'ta', 'hi', 'te', 'kn', 'ml'];
  if (!valid.includes(lang)) return { success: false, error: 'Unsupported language' };
  const tenantId = await getDefaultTenantId();
  await setSetting(tenantId, 'language', lang, 'system');
  revalidatePath('/');
  return { success: true };
}

export async function generate2faSecret() {
  const actor = await settingsManagerActor();
  if (!actor) throw new TwoFactorError('Unauthorized', 401);
  return startTwoFactorSetup(actor);
}

export async function verifyAndEnable2fa(setupToken: string, code: string) {
  const actor = await settingsManagerActor();
  if (!actor) return { success: false, error: 'Unauthorized' };
  try {
    await verifyTwoFactorSetup(actor, setupToken, code);
    revalidatePath('/settings');
    return { success: true };
  } catch (error) {
    return { success: false, error: error instanceof TwoFactorError ? error.message : '2FA verification failed' };
  }
}

export async function disable2fa() {
  const actor = await settingsManagerActor();
  if (!actor) throw new TwoFactorError('Unauthorized', 401);
  await disableTwoFactor(actor);
  revalidatePath('/settings');
  return { success: true };
}

export async function saveCompanyMfaPolicyAction(companyEnabled: boolean) {
  const actor = await settingsManagerActor();
  if (!actor || (actor.role !== 'superadmin' && actor.role !== 'developer')) {
    return { success: false, error: 'Unauthorized' };
  }
  try {
    const policy = await prisma.$transaction((tx) =>
      saveCompanyMfaPolicyInTx(tx, actor, Boolean(companyEnabled)),
    );
    revalidatePath(`/${actor.appType}/settings`);
    return { success: true, policy };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Failed to update MFA policy' };
  }
}

export async function saveStaffMfaOverrideAction(targetUserId: string, override: StaffMfaOverride) {
  const actor = await settingsManagerActor();
  if (!actor || (actor.role !== 'superadmin' && actor.role !== 'developer')) {
    return { success: false, error: 'Unauthorized' };
  }
  if (!targetUserId || !['inherit', 'required', 'disabled'].includes(override)) {
    return { success: false, error: 'Invalid MFA rule' };
  }
  try {
    const policy = await prisma.$transaction((tx) =>
      saveStaffMfaOverrideInTx(tx, actor, { targetUserId, override }),
    );
    revalidatePath(`/${actor.appType}/settings`);
    return { success: true, policy };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Failed to update staff MFA rule' };
  }
}

export async function importCustomers(data: unknown) {
  const actor = await settingsManagerActor();
  if (!actor) throw new Error('Unauthorized');
  const results = await importCustomerRows(actor, data);
  revalidatePath('/customers');
  return results;
}

export async function importCollections(data: any[]) {
  const session = await auth();
  if (!session?.user?.id) throw new Error('Unauthorized');
  const tenantId = await getDefaultTenantId();

  const results = { success: 0, failed: 0 };

  for (const item of data) {
    try {
      // Logic for bulk collection import
      results.success++;
    } catch {
      results.failed++;
    }
  }

  revalidatePath('/collection');
  return results;
}

export async function wipeDatabaseRecords(tablesToWipe: string[]) {
  const session = await auth();
  const role = (session?.user as any)?.role;
  const userId = session?.user?.id;
  
  if (!userId || role !== 'superadmin') {
    return { success: false, error: 'Unauthorized: Only Superadmins can perform this action' };
  }
  
  const tenantId = await getDefaultTenantId();
  const appType = await getUserAppType();
  const branchId = await getActiveBranchId();
  // Wipe only the active module + branch (SCOPE-2, SCOPE-3). "All Branches"
  // (branchId null) wipes every branch of this module — by selection (SCOPE-15).
  const branch = branchScopeWhere(branchId);
  const scope = { tenantId, appType, ...branch };

  try {
    await prisma.$transaction(async (tx) => {
      if (tablesToWipe.includes('loans')) {
        await tx.dailyCollection.deleteMany({ where: scope });
        await tx.collectionEntry.deleteMany({ where: { loan: scope } });
        await tx.payment.deleteMany({ where: { loan: scope } });
        await tx.penalty.deleteMany({ where: { loan: scope } });
        await tx.instalment.deleteMany({ where: { loan: scope } });
        await tx.loanCollateral.deleteMany({ where: { loan: scope } });
        await tx.loan.deleteMany({ where: scope });
      }

      if (tablesToWipe.includes('customers')) {
        await tx.guarantor.deleteMany({ where: { customer: scope } });
        await tx.vehicle.deleteMany({ where: { customer: scope } });
        await tx.securityCheque.deleteMany({ where: { customer: scope } });
        await tx.customer.deleteMany({ where: scope });
      }

      if (tablesToWipe.includes('accounting')) {
        await tx.accountEntry.deleteMany({ where: scope });
        // Wallet ledger drives Branch Cash / Agent Float / Released-to-Agent on
        // the dashboard. Clear the transactions first, then zero the balances by
        // removing the account rows (recreated lazily on next release/disburse).
        await tx.walletTransaction.deleteMany({ where: scope });
        await tx.cashHandover.deleteMany({ where: { tenantId, agent: { appType, ...branch } } });
        // AgentAccount has no branch column: scope through the agent's own branch.
        const agentIds = branchId
          ? (await tx.user.findMany({ where: { ...scope, role: 'agent' }, select: { id: true } })).map(u => u.id)
          : undefined;
        await tx.agentAccount.deleteMany({ where: { tenantId, appType, ...(agentIds && { agentId: { in: agentIds } }) } });
        await tx.branchCashAccount.deleteMany({ where: scope });
      }

      // Helper function to delete a specific set of users
      const deleteUsersByRole = async (rolesToDelete: string[]) => {
        const usersToDelete = await tx.user.findMany({
          where: { ...scope, role: { in: rolesToDelete } },
          select: { id: true },
        });
        const userIds = usersToDelete.map(u => u.id);

        if (userIds.length > 0) {
          // Delete daily collections and their entries for these users
          await tx.collectionEntry.deleteMany({
            where: { agentId: { in: userIds } },
          });
          await tx.dailyCollection.deleteMany({
            where: { agentId: { in: userIds } },
          });

          // Nullify customer agent assignments
          await tx.customer.updateMany({
            where: { tenantId, agentId: { in: userIds } },
            data: { agentId: null },
          });

          // Nullify loan creator references
          await tx.loan.updateMany({
            where: { tenantId, createdById: { in: userIds } },
            data: { createdById: null },
          });

          // Nullify penalty settler references
          await tx.penalty.updateMany({
            where: { settledById: { in: userIds } },
            data: { settledById: null },
          });

          // Delete approval requests made/reviewed by these users
          await tx.approvalRequest.deleteMany({
            where: { tenantId, requestedById: { in: userIds } },
          });
          await tx.approvalRequest.deleteMany({
            where: { tenantId, reviewedById: { in: userIds } },
          });

          // Delete branch requests made/reviewed by these users
          await tx.branchRequest.deleteMany({
            where: { tenantId, requestedById: { in: userIds } },
          });
          await tx.branchRequest.deleteMany({
            where: { tenantId, reviewedById: { in: userIds } },
          });

          // Nullify route assigned agent references
          await tx.route.updateMany({
            where: { tenantId, assignedAgentId: { in: userIds } },
            data: { assignedAgentId: null },
          });

          // Delete route-agent associations
          await tx.routeAgent.deleteMany({
            where: { agentId: { in: userIds } },
          });

          // Delete user-branch-module associations
          await tx.userBranchModule.deleteMany({
            where: { userId: { in: userIds } },
          });

          // Delete cash handover records
          await tx.cashHandover.deleteMany({
            where: {
              OR: [
                { agentId: { in: userIds } },
                { adminId: { in: userIds } },
              ]
            },
          });

          // Nullify vehicle repo flag references
          await tx.vehicle.updateMany({
            where: { tenantId, repoFlaggedById: { in: userIds } },
            data: { repoFlaggedById: null },
          });

          // Delete account entries created by these users
          await tx.accountEntry.deleteMany({
            where: { tenantId, createdBy: { in: userIds } },
          });

          // Delete the user records
          await tx.user.deleteMany({
            where: { id: { in: userIds } },
          });
        }
      };

      if (tablesToWipe.includes('agents')) {
        await deleteUsersByRole(['agent']);
      }

      if (tablesToWipe.includes('admins')) {
        await deleteUsersByRole(['admin']);
      }

      if (tablesToWipe.includes('agents_routes')) {
        // Delete both agents and admins when wiping routes
        await deleteUsersByRole(['agent', 'admin']);

        // Delete all routes and route-agent associations
        await tx.routeAgent.deleteMany({ where: { route: scope } });
        await tx.route.deleteMany({ where: scope });
      }

      if (tablesToWipe.includes('approvals')) {
        // Neither model has a branch column (SCOPE-18): scope through the filer.
        await tx.approvalRequest.deleteMany({ where: { tenantId, appType, requestedBy: branch } });
        await tx.auditLog.deleteMany({ where: { tenantId, user: { appType, ...branch } } });
      }
      
      await tx.auditLog.create({
        data: {
          tenantId,
          userId,
          action: 'database_wipe',
          entityType: 'system',
          newValue: JSON.stringify({ wiped: tablesToWipe, appType, branchId }),
        }
      });
    });

    revalidatePath('/dashboard');
    revalidatePath('/settings');
    return { success: true };
  } catch (err: any) {
    console.error('Failed to wipe database records:', err);
    return { success: false, error: err.message || 'Database wipe failed' };
  }
}

export async function saveThemeSettings(presetKey: string) {
  const session = await auth();
  const role = (session?.user as any)?.role;
  const userId = session?.user?.id;
  if (!userId || !['superadmin', 'developer'].includes(role)) {
    return { success: false, error: 'Only a superadmin can change the theme' };
  }
  const { getThemePreset, THEME_SETTING_KEY } = await import('@/lib/themes');
  const preset = presetKey === 'default' ? null : getThemePreset(presetKey);
  if (presetKey !== 'default' && !preset) {
    return { success: false, error: 'Unknown theme' };
  }

  const tenantId = await getDefaultTenantId();
  await Promise.all([
    setSetting(tenantId, THEME_SETTING_KEY, presetKey, 'branding'),
    // Concrete colours so web layout + mobile app read them directly.
    setSetting(tenantId, 'primary_color', preset?.primary ?? '#F5A623', 'branding'),
    setSetting(tenantId, 'primary_dark', preset?.primaryDark ?? '#E8930C', 'branding'),
    setSetting(tenantId, 'primary_light', preset?.primaryLight ?? '#FFF3E0', 'branding'),
    setSetting(tenantId, 'accent_color', preset?.accent ?? '#FFC107', 'branding'),
  ]);

  await prisma.auditLog.create({
    data: {
      tenantId,
      userId,
      action: 'update',
      entityType: 'settings',
      newValue: JSON.stringify({ category: 'theme', preset: presetKey }),
    },
  });

  revalidatePath('/', 'layout');
  return { success: true };
}

export async function saveNotificationSettings(formData: FormData) {
  const session = await auth();
  const role = (session?.user as any)?.role;
  const userId = session?.user?.id;
  if (!userId || !['admin', 'superadmin', 'developer'].includes(role)) {
    return { success: false, error: 'Unauthorized' };
  }
  const tenantId = await getDefaultTenantId();

  const whatsappSmsActive = formData.get('whatsapp_sms_active') === 'true' ? 'true' : 'false';
  const notifyChannelSms = formData.get('notify_channel_sms') === 'true' ? 'true' : 'false';
  const notifyChannelWhatsapp = formData.get('notify_channel_whatsapp') === 'true' ? 'true' : 'false';
  const notifyChannelEmail = formData.get('notify_channel_email') === 'true' ? 'true' : 'false';

  const notifyEventPaymentReceived = formData.get('notify_event_payment_received') === 'true' ? 'true' : 'false';
  const notifyEventDueReminder = formData.get('notify_event_due_reminder') === 'true' ? 'true' : 'false';
  const notifyEventLoanDisbursed = formData.get('notify_event_loan_disbursed') === 'true' ? 'true' : 'false';
  const notifyEventLoanOverdue = formData.get('notify_event_loan_overdue') === 'true' ? 'true' : 'false';
  const notifyEventLoanClosed = formData.get('notify_event_loan_closed') === 'true' ? 'true' : 'false';
  const notifyEventPenaltyAccrued = formData.get('notify_event_penalty_accrued') === 'true' ? 'true' : 'false';

  const msg91AuthKey = ((formData.get('msg91_auth_key') as string) || '').trim();
  const msg91SenderId = (formData.get('msg91_sender_id') as string) || 'LNTRCK';
  const msg91WhatsappNumber = (formData.get('msg91_whatsapp_number') as string) || '';

  const smtpHost = (formData.get('smtp_host') as string) || '';
  const smtpPort = (formData.get('smtp_port') as string) || '587';
  const smtpUser = (formData.get('smtp_user') as string) || '';
  const smtpPass = ((formData.get('smtp_pass') as string) || '').trim();
  const smtpFromName = (formData.get('smtp_from_name') as string) || '';

  await Promise.all([
    setSetting(tenantId, 'whatsapp_sms_active', whatsappSmsActive, 'notification'),
    setSetting(tenantId, 'notify_channel_sms', notifyChannelSms, 'notification'),
    setSetting(tenantId, 'notify_channel_whatsapp', notifyChannelWhatsapp, 'notification'),
    setSetting(tenantId, 'notify_channel_email', notifyChannelEmail, 'notification'),
    setSetting(tenantId, 'notify_event_payment_received', notifyEventPaymentReceived, 'notification'),
    setSetting(tenantId, 'notify_event_due_reminder', notifyEventDueReminder, 'notification'),
    setSetting(tenantId, 'notify_event_loan_disbursed', notifyEventLoanDisbursed, 'notification'),
    setSetting(tenantId, 'notify_event_loan_overdue', notifyEventLoanOverdue, 'notification'),
    setSetting(tenantId, 'notify_event_loan_closed', notifyEventLoanClosed, 'notification'),
    setSetting(tenantId, 'notify_event_penalty_accrued', notifyEventPenaltyAccrued, 'notification'),
    setSetting(tenantId, 'msg91_sender_id', msg91SenderId, 'notification'),
    setSetting(tenantId, 'msg91_whatsapp_number', msg91WhatsappNumber, 'notification'),
    setSetting(tenantId, 'smtp_host', smtpHost, 'notification'),
    setSetting(tenantId, 'smtp_port', smtpPort, 'notification'),
    setSetting(tenantId, 'smtp_user', smtpUser, 'notification'),
    setSetting(tenantId, 'smtp_from_name', smtpFromName, 'notification'),
  ]);

  if (msg91AuthKey) {
    await setSetting(tenantId, 'msg91_auth_key', encryptField(msg91AuthKey) || '', 'notification');
  }
  if (smtpPass) {
    await setSetting(tenantId, 'smtp_pass', encryptField(smtpPass) || '', 'notification');
  }

  await prisma.auditLog.create({
    data: {
      tenantId,
      userId,
      action: 'update',
      entityType: 'settings',
      newValue: JSON.stringify({ category: 'notification', whatsapp_sms_active: whatsappSmsActive }),
    },
  });

  revalidatePath('/settings');
  return { success: true };
}

export async function saveBureauSettings(formData: FormData) {
  const session = await auth();
  const role = (session?.user as any)?.role;
  const userId = session?.user?.id;
  if (!userId || !['admin', 'superadmin', 'developer'].includes(role)) {
    return { success: false, error: 'Unauthorized' };
  }
  const tenantId = await getDefaultTenantId();

  const provider = (formData.get('provider') as string) || 'CRIF';
  const environment = (formData.get('environment') as string) || 'sandbox';
  const memberId = formData.get('memberId') as string;
  const apiKey = formData.get('apiKey') as string;
  const apiSecret = formData.get('apiSecret') as string || '';
  const isActive = formData.get('isActive') === 'true';

  const certFile = formData.get('bureauCert') as File | null;
  const keyFile = formData.get('bureauKey') as File | null;

  const existingCred = await prisma.bureauCredential.findUnique({
    where: { tenantId }
  });

  let certPemBase64 = existingCred?.bureauCert || null;
  let keyPemBase64 = existingCred?.bureauKey || null;

  if (certFile && certFile.size > 0) {
    const certText = Buffer.from(await certFile.arrayBuffer()).toString('utf-8');
    certPemBase64 = encryptField(certText);
  }

  if (keyFile && keyFile.size > 0) {
    const keyText = Buffer.from(await keyFile.arrayBuffer()).toString('utf-8');
    keyPemBase64 = encryptField(keyText);
  }

  await prisma.bureauCredential.upsert({
    where: { tenantId },
    update: {
      provider,
      memberId: encryptField(memberId) || '',
      apiKey: encryptField(apiKey) || '',
      apiSecret: apiSecret ? (encryptField(apiSecret) || '') : null,
      bureauCert: certPemBase64,
      bureauKey: keyPemBase64,
      environment,
      isActive,
    },
    create: {
      tenantId,
      provider,
      memberId: encryptField(memberId) || '',
      apiKey: encryptField(apiKey) || '',
      apiSecret: apiSecret ? (encryptField(apiSecret) || '') : null,
      bureauCert: certPemBase64,
      bureauKey: keyPemBase64,
      environment,
      isActive,
    }
  });

  await prisma.auditLog.create({
    data: {
      tenantId,
      userId,
      action: 'update',
      entityType: 'settings',
      newValue: JSON.stringify({ category: 'bureau', provider, environment, hasCert: !!certPemBase64 }),
    },
  });

  revalidatePath('/settings');
  return { success: true };
}

export async function saveNotificationTemplate(data: {
  name: string;
  channel: string;
  lang: string;
  subject?: string | null;
  body: string;
  isActive?: boolean;
}) {
  const actor = await settingsManagerActor();
  if (!actor) return { success: false, error: 'Unauthorized' };
  try {
    await saveManagedNotificationTemplate(actor, data);
    revalidatePath('/settings');
    return { success: true };
  } catch (error) {
    return { success: false, error: error instanceof TemplateError ? error.message : 'Template save failed' };
  }
}

/**
 * Create a new branch for the tenant directly in Settings.
 * Gated by subscription plan limits (`maxBranches`) and tenant's subscribed modules.
 */
export async function createTenantBranch(formData: FormData) {
  const session = await auth();
  const role = (session?.user as any)?.role;
  const userId = session?.user?.id;
  if (!userId || !['superadmin', 'developer'].includes(role)) {
    return { success: false, error: 'Unauthorized: Only business owners (superadmin) can create branches.' };
  }

  const tenantId = await getDefaultTenantId();
  // SET-03: one implementation for web and v1 (lib/branches.ts).
  const res = await createTenantBranchFor({ userId, role, tenantId }, {
    name: formData.get('name') as string,
    code: formData.get('code') as string,
    phone: formData.get('phone') as string,
    address: formData.get('address') as string,
    enabledModules: formData.getAll('enabledModules').map(String),
  });
  if (res.success) {
    revalidatePath('/settings');
    revalidatePath('/portal');
  }
  return res;
}

/**
 * Update an existing branch in Settings.
 */
export async function updateTenantBranch(formData: FormData) {
  const session = await auth();
  const role = (session?.user as any)?.role;
  const userId = session?.user?.id;
  if (!userId || !['superadmin', 'developer'].includes(role)) {
    return { success: false, error: 'Unauthorized: Only business owners (superadmin) can manage branches.' };
  }

  const tenantId = await getDefaultTenantId();
  // SET-03: one implementation for web and v1 (lib/branches.ts).
  const res = await updateTenantBranchFor({ userId, role, tenantId }, {
    id: formData.get('id') as string,
    name: formData.get('name') as string,
    code: formData.get('code') as string,
    phone: formData.get('phone') as string,
    address: formData.get('address') as string,
    status: formData.get('status') as string,
    enabledModules: formData.getAll('enabledModules').map(String),
  });
  if (res.success) {
    revalidatePath('/settings');
    revalidatePath('/portal');
  }
  return res;
}

/**
 * Toggle branch status (active / inactive).
 */
export async function toggleBranchStatus(branchId: string, currentStatus: string) {
  const session = await auth();
  const role = (session?.user as any)?.role;
  const userId = session?.user?.id;
  if (!userId || !['superadmin', 'developer'].includes(role)) {
    return { success: false, error: 'Unauthorized' };
  }

  const tenantId = await getDefaultTenantId();
  const newStatus = currentStatus === 'active' ? 'inactive' : 'active';

  if (newStatus === 'active') {
    const sub = await prisma.tenantSubscription.findUnique({
      where: { tenantId },
      select: { maxBranches: true },
    });
    const activeCount = await prisma.branch.count({
      where: { tenantId, status: 'active' },
    });
    if (sub && sub.maxBranches > 0 && activeCount >= sub.maxBranches) {
      return {
        success: false,
        error: `Cannot activate branch. Plan limit reached (${activeCount}/${sub.maxBranches}). Upgrade your plan to activate more branches.`,
      };
    }
  }

  await prisma.branch.update({
    where: { id: branchId },
    data: { status: newStatus },
  });

  await prisma.auditLog.create({
    data: {
      tenantId,
      userId,
      action: 'update',
      entityType: 'branch',
      entityId: branchId,
      newValue: JSON.stringify({ status: newStatus }),
    },
  });

  revalidatePath('/settings');
  revalidatePath('/portal');
  return { success: true, status: newStatus };
}

/**
 * Create or update an Admin-customized Staff/Foreman role template scoped to the
 * tenant & module (e.g. "Head Foreman", "Co-Foreman", "Staff").
 */
export async function saveCustomRole(formData: FormData) {
  const actor = await settingsManagerActor();
  if (!actor) return { success: false, error: 'Unauthorized' };

  const {
    ALL_STAFF_PERMISSION_KEYS,
    parseStaffPermissions,
    serializeStaffPermissions,
  } = await import('@/lib/staffPermissions');
  const canModifyChitApprovalPermissions = (role: string) => role === 'superadmin' || role === 'developer';

  const id = ((formData.get('id') as string | null) ?? '').trim() || null;
  const name = ((formData.get('name') as string | null) ?? '').trim();
  const description = ((formData.get('description') as string | null) ?? '').trim() || null;
  const appType = ((formData.get('appType') as string | null) ?? (await getUserAppType())).trim() || 'microlending';
  if (!name) return { success: false, error: 'Role name is required.' };
  if (name.length > 60) return { success: false, error: 'Role name is too long (max 60 characters).' };

  const permsJsonInput = (formData.get('permissionsJson') as string | null) ?? null;
  let permissionsJson: string;
  if (permsJsonInput !== null) {
    const parsed = JSON.parse(permsJsonInput || '{}');
    permissionsJson = serializeStaffPermissions(parsed);
  } else {
    const obj: Record<string, boolean> = {};
    for (const k of ALL_STAFF_PERMISSION_KEYS) {
      const val = formData.get(`perm_${k}`);
      obj[k] = val === 'true' || val === 'on' || val === '1';
    }
    permissionsJson = serializeStaffPermissions(obj);
  }
  const requestedPerms = parseStaffPermissions(permissionsJson);

  const branchId = await getActiveBranchId();

  const conflict = await prisma.customRole.findFirst({
    where: {
      tenantId: actor.tenantId,
      appType,
      name,
      ...(id ? { id: { not: id } } : {}),
    },
    select: { id: true },
  });
  if (conflict) {
    return { success: false, error: `A role named "${name}" already exists in this module.` };
  }

  if (id) {
    const existing = await prisma.customRole.findFirst({
      where: { id, tenantId: actor.tenantId },
      select: { id: true, permissionsJson: true },
    });
    if (!existing) return { success: false, error: 'Custom role not found.' };
    if (!canModifyChitApprovalPermissions(actor.role)) {
      const prevPerms = parseStaffPermissions(existing.permissionsJson);
      if (
        Boolean(requestedPerms.canApproveSecurity) !== Boolean(prevPerms.canApproveSecurity) ||
        Boolean(requestedPerms.canReleasePayout) !== Boolean(prevPerms.canReleasePayout)
      ) {
        return {
          success: false,
          error: 'Only a Superadmin can grant or revoke Security Approval or Prize Payout privileges.',
        };
      }
    }

    await prisma.customRole.update({
      where: { id },
      data: { name, description, permissionsJson },
    });
    await prisma.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'update',
        entityType: 'custom_role',
        entityId: id,
        newValue: JSON.stringify({ name, appType, permissionsJson }),
      },
    }).catch(() => {});
  } else {
    if (
      !canModifyChitApprovalPermissions(actor.role) &&
      (requestedPerms.canApproveSecurity || requestedPerms.canReleasePayout)
    ) {
      return {
        success: false,
        error: 'Only a Superadmin can create a role with Security Approval or Prize Payout privileges.',
      };
    }
    const created = await prisma.customRole.create({
      data: {
        tenantId: actor.tenantId,
        branchId: branchId && branchId !== 'all' ? branchId : null,
        appType,
        name,
        description,
        baseRole: 'agent',
        permissionsJson,
        createdById: actor.userId,
      },
    });
    await prisma.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'create',
        entityType: 'custom_role',
        entityId: created.id,
        newValue: JSON.stringify({ name, appType, permissionsJson }),
      },
    }).catch(() => {});
  }

  revalidatePath(`/${appType}/settings`);
  return { success: true };
}

export async function saveChitApprovalPolicyAction(input: {
  adminCanApproveSecurity: boolean;
  adminCanReleasePayout: boolean;
}) {
  const actor = await settingsManagerActor();
  const canModifyChitApprovalPermissions = (role: string) => role === 'superadmin' || role === 'developer';
  const CHIT_ADMIN_APPROVE_SECURITY_KEY = 'chit_admin_approve_security';
  const CHIT_ADMIN_RELEASE_PAYOUT_KEY = 'chit_admin_release_payout';
  if (!actor || !canModifyChitApprovalPermissions(actor.role)) {
    return {
      success: false,
      error: 'Only a Superadmin or Developer can configure Admin security approval and payout release settings.',
    };
  }

  const adminCanApproveSecurity = Boolean(input.adminCanApproveSecurity);
  const adminCanReleasePayout = Boolean(input.adminCanReleasePayout);

  await Promise.all([
    setSetting(actor.tenantId, CHIT_ADMIN_APPROVE_SECURITY_KEY, adminCanApproveSecurity ? '1' : '0', 'chitfunds'),
    setSetting(actor.tenantId, CHIT_ADMIN_RELEASE_PAYOUT_KEY, adminCanReleasePayout ? '1' : '0', 'chitfunds'),
  ]);

  await prisma.auditLog
    .create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'update',
        entityType: 'app_setting',
        entityId: 'chit_approval_policy',
        newValue: JSON.stringify({ adminCanApproveSecurity, adminCanReleasePayout }),
      },
    })
    .catch(() => {});

  revalidatePath('/chitfunds/settings');
  revalidatePath('/chitfunds/chits', 'layout');
  return { success: true, adminCanApproveSecurity, adminCanReleasePayout };
}

export async function toggleUserChitApprovalAction(input: {
  userId: string;
  permissionKey: 'canApproveSecurity' | 'canReleasePayout';
  enabled: boolean;
}) {
  const actor = await settingsManagerActor();
  const canModifyChitApprovalPermissions = (role: string) => role === 'superadmin' || role === 'developer';
  if (!actor || !canModifyChitApprovalPermissions(actor.role)) {
    return {
      success: false,
      error: 'Only a Superadmin or Developer can enable or disable user approval & payout permissions.',
    };
  }

  if (input.permissionKey !== 'canApproveSecurity' && input.permissionKey !== 'canReleasePayout') {
    return { success: false, error: 'Invalid permission key.' };
  }

  const target = await prisma.user.findFirst({
    where: {
      id: input.userId,
      tenantId: actor.tenantId,
      role: { in: ['admin', 'agent'] },
    },
    select: {
      id: true,
      name: true,
      role: true,
      branchId: true,
      customRoleId: true,
      customRoleName: true,
      staffPermissions: true,
      customRole: { select: { id: true, name: true, status: true, permissionsJson: true } },
    },
  });
  if (!target) return { success: false, error: 'User not found.' };

  if (actor.role === 'superadmin' && target.branchId) {
    const ownedBranch = await prisma.branch.findFirst({
      where: { id: target.branchId, tenantId: actor.tenantId, superadminId: actor.userId },
      select: { id: true },
    });
    if (!ownedBranch) {
      return { success: false, error: 'Unauthorized: User belongs to a branch you do not own.' };
    }
  }

  const {
    hasAnyCustomStaffPermission,
    mergeStaffPermissions,
    parseStaffPermissions,
    serializeStaffPermissions,
  } = await import('@/lib/staffPermissions');

  const activeCustomRoleJson =
    target.customRole?.status === 'active' ? target.customRole.permissionsJson : null;
  const activeCustomPerms = activeCustomRoleJson ? parseStaffPermissions(activeCustomRoleJson) : null;
  const effectivePerms = mergeStaffPermissions(activeCustomRoleJson, target.staffPermissions);
  const nextPerms = parseStaffPermissions({
    ...effectivePerms,
    [input.permissionKey]: Boolean(input.enabled),
  });

  // If disabling a flag inherited from a shared CustomRole, materialize user-level permissions and detach CustomRole ID while keeping title.
  const detachCustomRole =
    !input.enabled && Boolean(activeCustomPerms?.[input.permissionKey]);

  const nextStaffPermsJson = hasAnyCustomStaffPermission(nextPerms)
    ? serializeStaffPermissions(nextPerms)
    : null;

  await prisma.user.update({
    where: { id: target.id },
    data: {
      staffPermissions: nextStaffPermsJson,
      ...(detachCustomRole
        ? {
            customRoleId: null,
            customRoleName: target.customRoleName || target.customRole?.name || null,
          }
        : {}),
    },
  });

  await prisma.auditLog
    .create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'update',
        entityType: 'user',
        entityId: target.id,
        newValue: JSON.stringify({
          scope: 'chit_approval_delegation',
          permissionKey: input.permissionKey,
          enabled: Boolean(input.enabled),
          role: target.role,
          name: target.name,
        }),
      },
    })
    .catch(() => {});

  revalidatePath('/chitfunds/settings');
  revalidatePath('/chitfunds/chits', 'layout');
  return {
    success: true,
    userId: target.id,
    canApproveSecurity: Boolean(nextPerms.canApproveSecurity),
    canReleasePayout: Boolean(nextPerms.canReleasePayout),
    customRoleDetached: detachCustomRole,
  };
}

export async function saveCustomerRouteModeAction(mode: string, targetAppType?: string) {
  const actor = await settingsManagerActor();
  if (!actor) return { success: false, error: 'Unauthorized' };

  const effApp = targetAppType || actor.appType || 'chitfunds';
  const validMode =
    mode === 'DISABLED' || mode === 'ENABLED_OPTIONAL' || mode === 'ENABLED_REQUIRED'
      ? mode
      : effApp === 'chitfunds'
        ? 'ENABLED_OPTIONAL'
        : 'ENABLED_REQUIRED';

  await setSetting(actor.tenantId, `customer_route_mode_${effApp}`, validMode, 'routes');
  await prisma.auditLog
    .create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'update',
        entityType: 'app_setting',
        entityId: `customer_route_mode_${effApp}`,
        newValue: JSON.stringify({ mode: validMode }),
      },
    })
    .catch(() => {});

  revalidatePath(`/${effApp}/settings`);
  revalidatePath(`/${effApp}/customers/new`);
  return { success: true, mode: validMode };
}

export async function saveChitVoiceSettingsAction(input: {
  speakingRate: number;
  voiceProfile: string;
}) {
  const actor = await settingsManagerActor();
  if (!actor) return { success: false, error: 'Unauthorized' };

  const rawRate = Number(input.speakingRate);
  const cleanRate = Number.isFinite(rawRate) && rawRate > 0
    ? Math.round(Math.min(1.2, Math.max(0.65, rawRate)) * 100) / 100
    : 0.88;
  const rawProfile = String(input.voiceProfile || '').trim().toUpperCase();
  const validProfile = ['MALE_CLASSIC', 'FEMALE_CLASSIC', 'MALE_WARM', 'FEMALE_NATURAL'].includes(rawProfile)
    ? rawProfile
    : 'MALE_CLASSIC';

  await Promise.all([
    setSetting(actor.tenantId, 'chit_voice_speaking_rate', String(cleanRate), 'chits'),
    setSetting(actor.tenantId, 'chit_voice_profile', validProfile, 'chits'),
  ]);
  await prisma.auditLog
    .create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'update',
        entityType: 'app_setting',
        entityId: 'chit_voice_settings',
        newValue: JSON.stringify({ speakingRate: cleanRate, voiceProfile: validProfile }),
      },
    })
    .catch(() => {});

  revalidatePath('/chitfunds/settings');
  revalidatePath('/chitfunds/chits');
  return { success: true, speakingRate: cleanRate, voiceProfile: validProfile };
}

export async function deleteCustomRole(roleId: string, appType = 'chitfunds') {
  const actor = await settingsManagerActor();
  if (!actor) return { success: false, error: 'Unauthorized' };

  const existing = await prisma.customRole.findFirst({
    where: { id: roleId, tenantId: actor.tenantId },
    select: { id: true, name: true },
  });
  if (!existing) return { success: false, error: 'Custom role not found.' };

  await prisma.$transaction(async (tx) => {
    await tx.user.updateMany({
      where: { customRoleId: roleId, tenantId: actor.tenantId },
      data: { customRoleId: null },
    });
    await tx.customRole.delete({ where: { id: roleId } });
    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'delete',
        entityType: 'custom_role',
        entityId: roleId,
        newValue: JSON.stringify({ name: existing.name }),
      },
    });
  });

  revalidatePath(`/${appType}/settings`);
  return { success: true };
}

