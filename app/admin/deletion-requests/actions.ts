'use server';

import { auth } from '@/lib/auth';
import { revalidatePath } from 'next/cache';
import {
  DELETION_STATUSES,
  type DeletionStatus,
  getDeletionRequestById,
  updateDeletionRequestStatus,
} from '@/lib/deletionRequests';
import { revokeStaffSessionsForDeletionRequest } from '@/lib/playStaff/maintenance';

export async function changeDeletionRequestStatus(id: string, status: string, adminNote?: string) {
  const session = await auth();
  const role = (session?.user as any)?.role;
  const actorUserId = (session?.user as any)?.id as string | undefined;
  if (role !== 'developer' || !actorUserId) {
    throw new Error('Unauthorized');
  }
  if (!id || !DELETION_STATUSES.includes(status as DeletionStatus)) return;

  let mergedNote = adminNote;
  if (status === 'completed') {
    const requestRow = await getDeletionRequestById(id);
    if (requestRow && requestRow.role !== 'borrower') {
      const revoked = await revokeStaffSessionsForDeletionRequest({
        email: requestRow.email,
        organization: requestRow.organization,
        actorUserId,
        reference: requestRow.reference,
      });
      const summary = `Sessions revoked (users: ${revoked.usersMatched}, play: ${revoked.playSessionsRevoked}, mobile: ${revoked.mobileTokensRevoked})`;
      mergedNote = adminNote?.trim() ? `${adminNote.trim()} | ${summary}` : summary;
    }
  }

  await updateDeletionRequestStatus(id, status as DeletionStatus, mergedNote);
  revalidatePath('/admin/deletion-requests');
}
