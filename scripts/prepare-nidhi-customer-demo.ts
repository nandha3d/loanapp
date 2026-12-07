import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { getDictionarySync } from '../lib/i18n';
import { issueFirstDemoAdminInvite, loadValidatedDemoRequest, prepareDemoResources, validateDemoDatabases, validateDemoRegistry } from '../lib/nidhi/demoBootstrap';
import { getLocalNidhiSmtpPort, localNidhiInvitationEmail, sendLocalNidhiInvitation } from '../lib/nidhi/localInvitationDelivery';
import { provisioningRequestId } from '../lib/nidhi/provisioningContract';

const require = createRequire(import.meta.url);
const adminSchema = z.object({
  name: z.string().trim().min(2).max(80),
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9_.-]{3,40}$/),
  phone: z.string().trim().regex(/^[0-9]{10,15}$/),
  email: z.email().trim().toLowerCase(),
});

function verifyMigratedTarget(databaseUrl: string) {
  try {
    execFileSync(process.execPath, [
      require.resolve('prisma'), 'migrate', 'diff', '--from-schema-datasource', 'prisma/schema.prisma',
      '--to-schema-datamodel', 'prisma/schema.prisma', '--exit-code',
    ], {
      env: { ...process.env, DATABASE_URL: databaseUrl },
      timeout: 45_000,
      stdio: 'pipe',
    });
  } catch {
    throw new Error('NIDHI_DEMO_TARGET_MIGRATION_CHECK_FAILED');
  }
}

async function main() {
  const requestId = provisioningRequestId.parse(process.argv[2]);
  const [command, ...extras] = process.argv.slice(3);
  if (extras.length || (command && command !== '--invite-first-admin')) throw new Error('NIDHI_DEMO_COMMAND_INVALID');
  const {
    NIDHI_DEMO_REGISTRY_DATABASE_URL: registryUrl, NIDHI_DEMO_TARGET_DATABASE_URL: targetUrl,
    NIDHI_DEMO_TARGET_ORIGIN: origin, NIDHI_CONTROL_PLANE_TENANT_ID: tenantId,
    NIDHI_DEMO_HEAD_OFFICE_NAME: headOfficeName,
  } = process.env;
  if (!registryUrl || !targetUrl || !origin || !tenantId || !headOfficeName) throw new Error('NIDHI_DEMO_CONFIGURATION_REQUIRED');
  validateDemoRegistry(registryUrl);
  const registry = new PrismaClient({ datasourceUrl: registryUrl });
  try {
    const request = await loadValidatedDemoRequest(registry, tenantId, requestId);
    const { edition, targetIdentity } = validateDemoDatabases(registryUrl, targetUrl, origin, request.slug);
    verifyMigratedTarget(targetUrl);
    const target = new PrismaClient({ datasourceUrl: targetUrl });
    try {
      const input = { origin: edition.origin, headOfficeName, targetIdentity };
      if (!command) {
        console.log(JSON.stringify(await prepareDemoResources(registry, target, tenantId, request, input)));
        return;
      }
      const admin = adminSchema.safeParse({
        name: process.env.NIDHI_DEMO_FIRST_ADMIN_NAME,
        username: process.env.NIDHI_DEMO_FIRST_ADMIN_USERNAME,
        phone: process.env.NIDHI_DEMO_FIRST_ADMIN_PHONE,
        email: process.env.NIDHI_DEMO_FIRST_ADMIN_EMAIL,
      });
      if (!admin.success) throw new Error('NIDHI_DEMO_FIRST_ADMIN_INPUT_INVALID');
      const email = localNidhiInvitationEmail(admin.data.email);
      const port = getLocalNidhiSmtpPort();
      if (!port) throw new Error('NIDHI_DEMO_MAILPIT_REQUIRED');
      if (!(process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET)) throw new Error('NIDHI_DEMO_AUTH_SECRET_REQUIRED');
      const invitation = await issueFirstDemoAdminInvite(registry, target, tenantId, request, input, admin.data);
      if (!invitation.accepted && !await sendLocalNidhiInvitation(
        { origin: edition.origin, email, port },
        { username: admin.data.username, inviteCode: invitation.code },
        getDictionarySync(invitation.language).nidhi,
      )) {
        throw new Error('NIDHI_DEMO_INVITATION_DELIVERY_FAILED');
      }
      console.log(JSON.stringify({
        requestId, tenantId: request.slug,
        state: invitation.accepted ? 'first_admin_accepted' : 'first_admin_invited',
        productionFinancialExecution: false,
      }));
    } finally {
      await target.$disconnect();
    }
  } finally {
    await registry.$disconnect();
  }
}

main().catch((error: unknown) => {
  const detail = error instanceof Error ? error.message : '';
  console.error(/^NIDHI_[A-Z_]+$/.test(detail) ? detail : 'NIDHI_DEMO_PREPARATION_FAILED');
  process.exitCode = 1;
});
