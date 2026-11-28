import { fail } from '@/lib/api/v1-envelope';
import { logoutPlayStaff, playOk } from '@/lib/playStaff/session';

export async function POST(request: Request) {
  try {
    await logoutPlayStaff(request);
    return playOk({ signedOut: true });
  } catch {
    return fail('Staff access is unavailable', 503);
  }
}
