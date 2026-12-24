'use server';

import { revalidatePath } from 'next/cache';
import { requestModule } from '@/lib/moduleRequests';
import { withActionAuth } from '@/lib/serverActionAuth';
import { isModuleKey } from '@/types/modules';

export async function submitModuleRequest(formData: FormData) {
  const appType = (formData.get('appType') as string | null)?.trim() || '';
  const reason = (formData.get('reason') as string | null)?.trim() || null;

  if (!appType || !isModuleKey(appType)) {
    return { success: false, error: 'Invalid module selected' };
  }

  return withActionAuth(['superadmin'], async ({ userId, tenantId }) => {
    const result = await requestModule({ tenantId, userId }, appType, reason);
    if (!result.success) return result;
    revalidatePath('/module-requests');
    revalidatePath('/admin/module-requests');
    return { success: true };
  });
}
