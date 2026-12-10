import { existsSync, readFileSync } from 'node:fs';
import { z } from 'zod';
import prisma from '../lib/db';
import { issueNidhiRecoveryTokenInTx } from '../lib/nidhi/authRecovery';
import { setNidhiDemoAccessExpiryInTx, setNidhiDemoViewerInTx } from '../lib/nidhi/authority';
import { getNidhiCustomerProfile, getNidhiHostedProfile, NIDHI_APP_TYPE, NIDHI_MEMBER_PORTAL_LOGIN_PATH, NIDHI_RESET_PASSWORD_PATH } from '../lib/nidhi/edition';
import { enrollMemberPortalCredential, revokeMemberPortalCredential } from '../lib/nidhi/memberPortalAuth';

function loadEnvIfPresent(useLocal: boolean) {
  const candidates = useLocal ? ['.env', '.env.local'] : ['.env'];
  for (const file of candidates) {
    if (!existsSync(file)) continue;
    const raw = readFileSync(file, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      if (process.env[key] !== undefined) continue;
      let val = trimmed.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      process.env[key] = val;
    }
  }
}

function argVal(prefix: string): string | null {
  const hit = process.argv.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length).trim() : null;
}

async function main() {
  const useLocal = process.argv.includes('--local');
  loadEnvIfPresent(useLocal);
  const profile = useLocal ? getNidhiCustomerProfile() : getNidhiHostedProfile();
  if (!profile) throw new Error('NIDHI_HOSTED_OR_LOCAL_PROFILE_REQUIRED');

  const days = z.coerce.number().int().min(1).max(7).parse(argVal('--days=') ?? '7');
  const accessExpiry = new Date(Date.now() + days * 24 * 60 * 60_000);
  const memberNumber = argVal('--member-number=');
  if (memberNumber !== null) {
    z.string().min(2).max(64).parse(memberNumber);
    if (process.argv.includes('--revoke')) {
      await revokeMemberPortalCredential(profile.tenantId, memberNumber);
      console.log(JSON.stringify({ memberNumber, revoked: true }));
      return;
    }
    const issued = await enrollMemberPortalCredential(profile.tenantId, memberNumber, accessExpiry);
    console.log(JSON.stringify({ ...issued, loginUrl: new URL(NIDHI_MEMBER_PORTAL_LOGIN_PATH, profile.origin).href }));
    return;
  }
  const username = z.string().trim().regex(/^[a-z0-9_.-]{3,40}$/i).parse(argVal('--username='));
  const markViewer = argVal('--viewer=') === '1';

  const user = await prisma.user.findFirst({
    where: {
      tenantId: profile.tenantId,
      appType: NIDHI_APP_TYPE,
      username,
      role: { in: ['superadmin', 'admin', 'agent'] },
      status: 'active',
      deletedAt: null,
    },
    select: { id: true, username: true, role: true },
  });
  if (!user) throw new Error('NIDHI_DEMO_USER_NOT_FOUND');

  const issued = await prisma.$transaction(async (tx) => {
    await setNidhiDemoAccessExpiryInTx(tx, profile.tenantId, user.id, accessExpiry);
    if (markViewer) {
      await setNidhiDemoViewerInTx(tx, profile.tenantId, user.id, {
        enabled: true,
        expiresAt: accessExpiry.toISOString(),
        actorId: 'operator_cli',
      });
    }
    return issueNidhiRecoveryTokenInTx(tx, {
      tenantId: profile.tenantId,
      userId: user.id,
      kind: 'invite',
      issuedBy: null,
      ttlMinutes: days * 24 * 60,
    });
  });

  const inviteUrl = new URL(NIDHI_RESET_PASSWORD_PATH, profile.origin);
  inviteUrl.searchParams.set('identifier', user.username);

  console.log(JSON.stringify({
    tenantId: profile.tenantId,
    username: user.username,
    role: markViewer ? 'nidhi_demo_viewer' : user.role,
    accessExpiresAt: accessExpiry.toISOString(),
    inviteExpiresAt: issued.expiresAt,
    resetUrl: inviteUrl.href,
    oneTimeCode: issued.code,
  }, null, 2));
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : 'NIDHI_HOSTED_INVITE_FAILED');
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
