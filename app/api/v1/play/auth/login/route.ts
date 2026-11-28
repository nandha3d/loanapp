import { z } from 'zod';
import { fail } from '@/lib/api/v1-envelope';
import { isPlayStaffEnabled, loginPlayStaff } from '@/lib/playStaff/session';

const bodySchema = z.object({
  organisation: z.string().trim().toLowerCase().min(1).max(191),
  username: z.string().trim().toLowerCase().min(1).max(191),
  password: z.string().min(1).max(1024),
  code: z.string().regex(/^\d{6}$/).optional(),
}).strict();

export async function POST(request: Request) {
  if (!isPlayStaffEnabled()) return fail('Staff access is unavailable', 503);
  const result = bodySchema.safeParse(await request.json().catch(() => null));
  if (!result.success) return fail('Invalid sign-in request', 400);
  try {
    return await loginPlayStaff(request, result.data);
  } catch {
    return fail('Staff access is unavailable', 503);
  }
}
