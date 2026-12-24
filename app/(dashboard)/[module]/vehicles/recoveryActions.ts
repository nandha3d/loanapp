'use server';

import prisma from '@/lib/db';
import { changeRecovery, RecoveryError } from '@/lib/autofinance/recovery';
import { getActiveBranchId } from '@/lib/branch';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { getDefaultTenantId, getUserAppType } from '@/lib/tenant';
import { requireModule } from '@/lib/moduleGate';
import { modulePath } from '@/types/modules';

/**
 * Vehicle recovery: seizure and release.
 *
 * Replaces the flat `Vehicle.repoFlag` toggle with an auditable episode
 * (`VehicleRecovery`) carrying the yard location, the seizing agent and the
 * itemised seizing charges. `repoFlag` is kept in sync so every existing
 * screen, report and mobile payload keeps working unchanged.
 */

async function requireAdmin() {
  const session = await auth();
  const role = (session?.user as any)?.role;
  if (!session?.user) redirect('/login');
  if (role === 'agent') redirect(modulePath(await getUserAppType(), '/collection'));
  return session;
}

async function record(form: FormData, action: 'seize' | 'release') {
  const session = await requireAdmin();
  const tenantId = await getDefaultTenantId();
  const appType = await getUserAppType();
  await requireModule(tenantId, 'autofinance');
  const ctx = { tenantId, appType, branchId: await getActiveBranchId(),
    userId: session.user.id!, role: session.user.role };
  const raw = Object.fromEntries(form.entries());
  const episode = action === 'release' ? await prisma.vehicleRecovery.findFirst({
    where: { tenantId, id: String(raw.recoveryId || ''), status: 'seized' },
    select: { vehicleId: true, loan: { select: { loanCode: true } } },
  }) : null;
  const id = action === 'release' ? episode?.vehicleId : String(raw.vehicleId || '');
  if (!id) return { error: 'Vehicle or open seizure not found' };
  try {
    await changeRecovery(ctx, id, { ...raw, action, seizingCharges: raw.seizingCharges || '0',
      releasedAt: raw.releasedAt || new Date().toISOString().slice(0, 10),
      chargesCollected: raw.chargesCollected || '0', paymentMode: raw.paymentMode || 'cash' });
  } catch (error) {
    if (error instanceof RecoveryError) return { error: error.message };
    throw error;
  }
  revalidatePath(modulePath(appType, '/vehicles/' + id));
  revalidatePath(modulePath(appType, '/vehicles'));
  revalidatePath(modulePath(appType, '/loans'));
  if (episode) revalidatePath(modulePath(appType, '/loans/' + episode.loan.loanCode));
  return { success: true };
}

export async function seizeVehicle(formData: FormData) {
  return record(formData, 'seize');
}

export async function releaseVehicle(formData: FormData) {
  return record(formData, 'release');
}
