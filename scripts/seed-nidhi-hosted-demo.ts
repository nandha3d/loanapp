import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { Prisma } from '@prisma/client';
import { hash } from 'bcryptjs';
import prisma from '../lib/db';
import { formatBusinessDate } from '../lib/businessTime';
import { encryptField } from '../lib/pii';
import { commandRules } from '../lib/nidhi/policy';
import { prepareEncryptedEvidence, storeEncryptedEvidenceInTx } from '../lib/nidhi/evidenceStorage';
import { NIDHI_ONBOARDING_FLAG, NIDHI_ONBOARDING_POLICY_PREFIX } from '../lib/nidhi/membership/onboardingContract';
import {
  approveCompanyApplicabilityProfile,
  proposeClauseRevision,
  proposeCompanyApplicabilityProfile,
  publishRegulatoryBundle,
  reviewClauseRevision,
} from '../lib/nidhi/regulatory/bundleService';
import { STARTER_STATUTORY_CLAUSES } from '../lib/nidhi/regulatory/clauseCatalogue';
import { evaluateStatutoryCompliance, persistEvaluationSnapshotInTx } from '../lib/nidhi/regulatory/evaluator';
import {
  importRegulatorySourceArtifact,
  reviewRegulatorySourceArtifact,
} from '../lib/nidhi/regulatory/sourceLibrary';
import { buildVerifiedSourceRegister, REGULATORY_SOURCE_INVENTORY } from '../lib/nidhi/regulatorySourceCatalogue';
import { computeSyntheticFixtureDigest, repairNidhiSyntheticFixtures } from '../lib/nidhi/syntheticFixtureRepair';
import { nidhiPostingIntentRef, runNidhiLedgerTransaction } from '../lib/accounting/nidhiLedger';
import { buildSandboxLedgerMatrixSummary, ensureNidhiSandboxCoaAndPeriodInTx } from '../lib/nidhi/activation';
import { computeRule14ReferenceDate } from '../lib/nidhi/reports';
import {
  readAuthorityGrantsInTx,
  setNidhiDemoViewerInTx,
} from '../lib/nidhi/authority';
import { applyNidhiDepositAccount, approveNidhiDepositAccount, depositAccountAdmissionIntent, fixedDepositFundingDraft, fundNidhiFixedDeposit } from '../lib/nidhi/deposits/accounts';
import { approveNidhiDepositLimits, approveNidhiDepositProduct, depositLimitsIntent, depositProductIntent, proposeNidhiDepositLimits, proposeNidhiDepositProduct, quoteNidhiDeposit } from '../lib/nidhi/deposits/products';
import { postNidhiRecurringReceiptInTx, recurringDraft } from '../lib/nidhi/deposits/recurring';
import { issueOrReprintFdCertificate } from '../lib/nidhi/deposits/fdLifecycle';
import { saveDepositSchemeDraft, submitDepositSchemeVersion } from '../lib/nidhi/deposits/schemeBuilder';
import { depositTerms } from '../lib/nidhi/deposits/terms';
import { openSavingsAccount, placeOrReleaseSavingsHold, reviewSavingsSchemeVersion, saveSavingsSchemeDraft, submitSavingsSchemeVersion } from '../lib/nidhi/deposits/savingsAccount';
import {
  getNidhiCustomerProfile,
  getNidhiHostedProfile,
  NIDHI_APP_TYPE,
  NIDHI_CUSTOMER_WORKSPACE_FLAG,
} from '../lib/nidhi/edition';
import { buildNidhiLoanFundingApprovalIntent, buildNidhiLoanFundingDraft, buildNidhiLoanSanctionIntent, fundNidhiSecuredLoanInTx, sanctionNidhiSecuredLoanInTx } from '../lib/nidhi/lending';
import { approveNidhiMembership, approveNidhiMembershipInTx, approveNidhiShareTerms, memberAdmissionIntent, proposeNidhiShareTerms, shareTermsIntent, submitNidhiMembership } from '../lib/nidhi/membership/members';
import { nomineeRevisionIntent, proposeNidhiNominees, verifyNidhiNominees } from '../lib/nidhi/membership/nominees';
import { issueOrReprintNidhiShareCertificate } from '../lib/nidhi/membership/shareLifecycle';
import { allotNidhiShares, postNidhiShareSubscription, requestNidhiShares, shareAllotmentDraft, shareSubscriptionDraft } from '../lib/nidhi/membership/shares';
import { recordSandboxPolicyDecision, type NidhiPolicyActor } from '../lib/nidhi/policyStore';
import { openNidhiTellerSessionInTx } from '../lib/nidhi/teller';
import { intakeGoldOrSilverAppraisal, acceptCollateralDualCustody } from '../lib/nidhi/collateralCustody';
import { logRecoveryFollowUp, recordLoanClassificationRun } from '../lib/nidhi/recoveryLifecycle';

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

function getArgValue(prefix: string): string | null {
  const hit = process.argv.find((arg) => arg.startsWith(prefix));
  return hit ? hit.slice(prefix.length).trim() : null;
}

function assertSandboxDatabaseUrl(rawUrl: string | undefined) {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl ?? '');
  } catch {
    throw new Error('NIDHI_DEMO_DB_INVALID');
  }
  if (parsed.protocol !== 'mysql:' || !/^\/nidhi_sandbox_[a-z0-9_]+$/.test(parsed.pathname)) {
    throw new Error('NIDHI_DEMO_SANDBOX_SCHEMA_REQUIRED');
  }
  return parsed.pathname.slice(1);
}

async function resetSandboxSchema(tenantId: string, confirmTenant: string | null) {
  if (!confirmTenant || confirmTenant !== tenantId) {
    throw new Error('NIDHI_DEMO_RESET_CONFIRMATION_REQUIRED');
  }
  const otherTenants = await prisma.tenant.count({
    where: { id: { not: tenantId } },
  });
  if (otherTenants > 0) {
    throw new Error('NIDHI_DEMO_RESET_MULTI_TENANT_ABORTED');
  }

  const tables = await prisma.$queryRaw<Array<{ tableName: string }>>`
    SELECT TABLE_NAME AS tableName
    FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'
  `;

  await prisma.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 0');
  try {
    for (const { tableName } of tables) {
      if (tableName === '_prisma_migrations') continue;
      if (!/^[A-Za-z0-9_]+$/.test(tableName)) continue;
      await prisma.$executeRawUnsafe(`TRUNCATE TABLE \`${tableName}\``);
    }
  } finally {
    await prisma.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 1');
  }
}

async function main() {
  const useLocal = process.argv.includes('--local');
  const shouldReset = process.argv.includes('--reset');
  const captureFixture = process.argv.includes('--onboarding-capture');
  const confirmTenant = getArgValue('--confirm-tenant=');
  const printInitialPasswords = process.argv.includes('--print-initial-passwords');
  loadEnvIfPresent(useLocal);

  const profile = useLocal ? getNidhiCustomerProfile() : getNidhiHostedProfile();
  if (!profile) {
    throw new Error('NIDHI_HOSTED_OR_LOCAL_PROFILE_REQUIRED');
  }
  const schemaName = assertSandboxDatabaseUrl(process.env.DATABASE_URL);
  if (captureFixture && (!useLocal || !/^nidhi_sandbox_capture_[a-f0-9]{16}$/.test(schemaName) ||
      !['localhost', '127.0.0.1', '[::1]'].includes(new URL(process.env.DATABASE_URL!).hostname))) {
    throw new Error('NIDHI_CAPTURE_FIXTURE_REQUIRES_DISPOSABLE_LOOPBACK_SCHEMA');
  }
  const tenantId = profile.tenantId;

  if (shouldReset) {
    await resetSandboxSchema(tenantId, confirmTenant);
  }

  const defaultPassword = process.env.NIDHI_DEMO_DEFAULT_PASSWORD?.trim();
  const generatedCreds: Record<string, string> = {};

  const bootstrap = await prisma.$transaction(async (tx) => {
    const otherActive = await tx.tenant.count({
      where: { id: { not: tenantId }, status: 'active', deletedAt: null },
    });
    if (otherActive > 0) throw new Error('NIDHI_SINGLE_ACTIVE_TENANT_VIOLATION');

    await tx.tenant.upsert({
      where: { id: tenantId },
      update: { status: 'active', deletedAt: null, name: 'Navodaya Synthetic Nidhi Limited' },
      create: { id: tenantId, slug: tenantId, name: 'Navodaya Synthetic Nidhi Limited', status: 'active' },
    });

    await tx.tenantSubscription.upsert({
      where: { tenantId },
      update: {
        status: 'active',
        plan: 'pro',
        premiumAccountingEnabled: true,
        enabledModules: JSON.stringify([NIDHI_APP_TYPE]),
      },
      create: {
        tenantId,
        status: 'active',
        plan: 'pro',
        premiumAccountingEnabled: true,
        enabledModules: JSON.stringify([NIDHI_APP_TYPE]),
      },
    });

    await tx.appSetting.upsert({
      where: { tenantId_key: { tenantId, key: NIDHI_CUSTOMER_WORKSPACE_FLAG } },
      update: { value: '1', group: 'features' },
      create: { tenantId, key: NIDHI_CUSTOMER_WORKSPACE_FLAG, value: '1', group: 'features' },
    });

    await tx.appSetting.upsert({
      where: { tenantId_key: { tenantId, key: 'nidhi_company_profile' } },
      update: {
        value: JSON.stringify({
          legalName: 'Navodaya Synthetic Nidhi Limited',
          registrationNumber: 'U65999TN2026PLN000001',
          address: '42 Synthetic Anna Salai, Chennai 600002 (Demo Only)',
          supportEmail: 'ops@navodaya-nidhi.synthetic.test',
          supportPhone: '9000000000',
          timezone: 'Asia/Kolkata',
          fiscalYearStartMonth: 4,
        }),
        group: 'nidhi_company',
      },
      create: {
        tenantId,
        key: 'nidhi_company_profile',
        value: JSON.stringify({
          legalName: 'Navodaya Synthetic Nidhi Limited',
          registrationNumber: 'U65999TN2026PLN000001',
          address: '42 Synthetic Anna Salai, Chennai 600002 (Demo Only)',
          supportEmail: 'ops@navodaya-nidhi.synthetic.test',
          supportPhone: '9000000000',
          timezone: 'Asia/Kolkata',
          fiscalYearStartMonth: 4,
        }),
        group: 'nidhi_company',
      },
    });

    const ensureUser = async (spec: {
      username: string;
      name: string;
      phone: string;
      email: string;
      role: 'superadmin' | 'admin' | 'agent';
      isPrimaryAdmin?: boolean;
      branchId?: string | null;
    }) => {
      let existing = await tx.user.findUnique({ where: { tenantId_username: { tenantId, username: spec.username } } });
      if (!existing) {
        const plain = defaultPassword || `Demo#${randomBytes(6).toString('hex')}`;
        generatedCreds[spec.username] = plain;
        existing = await tx.user.create({
          data: {
            tenantId,
            appType: NIDHI_APP_TYPE,
            branchId: spec.branchId ?? null,
            role: spec.role,
            isPrimaryAdmin: Boolean(spec.isPrimaryAdmin),
            name: spec.name,
            username: spec.username,
            phone: spec.phone,
            email: spec.email,
            passwordHash: await hash(plain, 12),
            status: 'active',
          },
        });
      }
      return existing;
    };

    const demoAdmin = await ensureUser({
      username: 'demo_admin',
      name: 'Demo Managing Director',
      phone: '9000000800',
      email: 'demo-admin@synthetic.test',
      role: 'superadmin',
      isPrimaryAdmin: true,
    });

    const hoBranch = await tx.branch.upsert({
      where: { tenantId_code: { tenantId, code: 'HO' } },
      update: { status: 'active', deletedAt: null, enabledModules: JSON.stringify([NIDHI_APP_TYPE]), superadminId: demoAdmin.id },
      create: {
        tenantId,
        name: 'Chennai Head Office (Demo)',
        code: 'HO',
        status: 'active',
        enabledModules: JSON.stringify([NIDHI_APP_TYPE]),
        superadminId: demoAdmin.id,
      },
    });
    const southBranch = await tx.branch.upsert({
      where: { tenantId_code: { tenantId, code: 'BR2' } },
      update: { status: 'active', deletedAt: null, enabledModules: JSON.stringify([NIDHI_APP_TYPE]), superadminId: demoAdmin.id },
      create: {
        tenantId,
        name: 'Madurai South Branch (Demo)',
        code: 'BR2',
        status: 'active',
        enabledModules: JSON.stringify([NIDHI_APP_TYPE]),
        superadminId: demoAdmin.id,
      },
    });

    if (demoAdmin.branchId !== hoBranch.id) {
      await tx.user.update({ where: { id: demoAdmin.id }, data: { branchId: hoBranch.id } });
    }

    const demoMaker = await ensureUser({
      username: 'demo_maker',
      name: 'Demo Operations Maker',
      phone: '9000000801',
      email: 'demo-maker@synthetic.test',
      role: 'admin',
      branchId: hoBranch.id,
    });
    const demoChecker = await ensureUser({
      username: 'demo_checker',
      name: 'Demo Compliance Checker',
      phone: '9000000802',
      email: 'demo-checker@synthetic.test',
      role: 'superadmin',
      branchId: hoBranch.id,
    });
    const demoTeller = await ensureUser({
      username: 'demo_teller',
      name: 'Demo Branch Teller',
      phone: '9000000803',
      email: 'demo-teller@synthetic.test',
      role: 'agent',
      branchId: hoBranch.id,
    });
    const demoViewer = await ensureUser({
      username: 'demo_viewer',
      name: 'Demo Client Viewer',
      phone: '9000000804',
      email: 'demo-viewer@synthetic.test',
      role: 'agent',
      branchId: hoBranch.id,
    });

    for (const u of [demoAdmin, demoMaker, demoChecker, demoTeller, demoViewer]) {
      const branchesForUser = u.id === demoTeller.id ? [hoBranch] : [hoBranch, southBranch];
      for (const b of branchesForUser) {
        await tx.userBranchModule.upsert({
          where: { userId_branchId: { userId: u.id, branchId: b.id } },
          update: { enabledModules: JSON.stringify([NIDHI_APP_TYPE]) },
          create: { userId: u.id, branchId: b.id, enabledModules: JSON.stringify([NIDHI_APP_TYPE]) },
        });
      }
    }

    await setNidhiDemoViewerInTx(tx, tenantId, demoViewer.id, {
      enabled: true,
      expiresAt: null,
      actorId: demoAdmin.id,
    });

    const grants = await readAuthorityGrantsInTx(tx, tenantId);
    const ensureGrant = (userId: string, role: 'maker' | 'checker' | 'teller', branchId: string, reason: string) => {
      const active = grants.some(
        (g) => g.userId === userId && g.role === role && !g.revokedAt && (!g.expiresAt || new Date(g.expiresAt) > new Date()),
      );
      if (!active) {
        grants.push({
          id: `auth-${randomUUID()}`,
          userId,
          role,
          branchId,
          grantedById: demoAdmin.id,
          grantedAt: new Date().toISOString(),
          expiresAt: null,
          revokedAt: null,
          revokedById: null,
          reason,
          isDelegation: false,
        });
      }
    };
    ensureGrant(demoMaker.id, 'maker', '*', 'Hosted demo maker appointment');
    ensureGrant(demoChecker.id, 'checker', '*', 'Hosted demo checker appointment');
    ensureGrant(demoTeller.id, 'teller', hoBranch.id, 'Hosted demo teller appointment');
    if (captureFixture) ensureGrant(demoAdmin.id, 'maker', hoBranch.id, 'Isolated savings fixture appointment');
    await tx.appSetting.upsert({
      where: { tenantId_key: { tenantId, key: 'nidhi_authority_grants' } },
      update: { value: JSON.stringify(grants), group: 'nidhi_authority' },
      create: { tenantId, key: 'nidhi_authority_grants', value: JSON.stringify(grants), group: 'nidhi_authority' },
    });

    const accounting = await ensureNidhiSandboxCoaAndPeriodInTx(tx, tenantId, NIDHI_APP_TYPE);
    const now = new Date();
    const expiredPolicy = await tx.nidhiPolicyVersion.findFirst({
      where: { tenantId, appType: NIDHI_APP_TYPE, versionCode: 'DEMO-POL-V0-EXPIRED' },
    });
    if (!expiredPolicy) {
      await tx.nidhiPolicyVersion.create({
        data: {
          tenantId,
          appType: NIDHI_APP_TYPE,
          versionCode: 'DEMO-POL-V0-EXPIRED',
          legalEntityRef: 'navodaya-synthetic-nidhi',
          legalRegime: 'NIDHI_RULES_2014',
          sourceRegister: buildVerifiedSourceRegister('Nidhi Rules 2014 (Historical)'),
          evidenceHash: computeSyntheticFixtureDigest('DEMO-POL-V0-EXPIRED', { versionCode: 'DEMO-POL-V0-EXPIRED', regime: 'NIDHI_RULES_2014' }),
          appliesFrom: new Date(Date.UTC(now.getUTCFullYear() - 2, 0, 1)),
          appliesUntil: new Date(Date.UTC(now.getUTCFullYear() - 1, 11, 31)),
          makerId: demoMaker.id,
          makerBranchId: hoBranch.id,
          approval: {
            create: {
              checkerId: demoChecker.id,
              checkerBranchId: hoBranch.id,
              signedEvidenceHash: computeSyntheticFixtureDigest('DEMO-POL-V0-EXPIRED-APPROVAL', { versionCode: 'DEMO-POL-V0-EXPIRED', checker: 'demo_checker' }),
              approvedAt: new Date(Date.UTC(now.getUTCFullYear() - 2, 0, 2)),
            },
          },
        },
      });
    }
    // A provisioned sandbox can already have an approved version. Posting decisions
    // must bind to that version instead of introducing an overlapping approval.
    const activeVersions = await tx.nidhiPolicyVersion.findMany({
      where: {
        tenantId,
        appType: NIDHI_APP_TYPE,
        appliesFrom: { lte: now },
        appliesUntil: { gt: now },
        approval: { is: { approvedAt: { lte: now } } },
      },
      take: 2,
    });
    if (activeVersions.length > 1) throw new Error('NIDHI_DEMO_AMBIGUOUS_ACTIVE_POLICY');
    let [policyVersion] = activeVersions;
    if (!policyVersion) {
      policyVersion = await tx.nidhiPolicyVersion.create({
        data: {
          tenantId,
          appType: NIDHI_APP_TYPE,
          versionCode: 'DEMO-POL-V1',
          legalEntityRef: 'navodaya-synthetic-nidhi',
          legalRegime: 'NIDHI_RULES_2014',
          sourceRegister: buildVerifiedSourceRegister('Nidhi Rules 2014'),
          evidenceHash: computeSyntheticFixtureDigest('DEMO-POL-V1', { versionCode: 'DEMO-POL-V1', regime: 'NIDHI_RULES_2014' }),
          appliesFrom: new Date(Date.UTC(now.getUTCFullYear(), 0, 1)),
          appliesUntil: new Date(Date.UTC(now.getUTCFullYear() + 2, 11, 31)),
          makerId: demoMaker.id,
          makerBranchId: hoBranch.id,
          approval: {
            create: {
              checkerId: demoChecker.id,
              checkerBranchId: hoBranch.id,
              signedEvidenceHash: computeSyntheticFixtureDigest('DEMO-POL-V1-APPROVAL', { versionCode: 'DEMO-POL-V1', checker: 'demo_checker' }),
              approvedAt: new Date(now.getTime() - 3_600_000),
            },
          },
        },
      });
    }

    for (const spec of [
      { collateralClass: 'GOLD', maxLtvPct: '75.00', maxTenureMonths: 12, maxRateSpreadPct: '2.00', memberExposureCap: '500000.00', maxValuationAgeDays: 30, requireFirstNamedJointHolder: true },
      { collateralClass: 'PROPERTY', maxLtvPct: '50.00', maxTenureMonths: 60, maxRateSpreadPct: '2.00', memberExposureCap: '1000000.00', maxValuationAgeDays: 90, requireFirstNamedJointHolder: true },
      { collateralClass: 'FD_LIEN', maxLtvPct: '75.00', maxTenureMonths: 36, maxRateSpreadPct: '2.00', memberExposureCap: '1000000.00', maxValuationAgeDays: 90, requireFirstNamedJointHolder: true },
    ] as const) {
      const exists = await tx.nidhiLendingPolicyTerms.findUnique({
        where: {
          tenantId_appType_policyVersionId_collateralClass: {
            tenantId,
            appType: NIDHI_APP_TYPE,
            policyVersionId: policyVersion.id,
            collateralClass: spec.collateralClass,
          },
        },
      });
      if (!exists) {
        await tx.nidhiLendingPolicyTerms.create({
          data: {
            tenantId,
            appType: NIDHI_APP_TYPE,
            policyVersionId: policyVersion.id,
            ...spec,
            evidenceHash: computeSyntheticFixtureDigest(`LENDING_TERMS_${spec.collateralClass}`, spec),
            makerId: demoMaker.id,
            checkerId: demoChecker.id,
            approvedAt: new Date(now.getTime() - 3_600_000),
          },
        });
      }
    }

    const pendingPolicy = await tx.nidhiPolicyVersion.findFirst({
      where: { tenantId, appType: NIDHI_APP_TYPE, versionCode: 'DEMO-POL-V2-PENDING' },
    });
    if (!pendingPolicy) {
      await tx.nidhiPolicyVersion.create({
        data: {
          tenantId,
          appType: NIDHI_APP_TYPE,
          versionCode: 'DEMO-POL-V2-PENDING',
          legalEntityRef: 'navodaya-synthetic-nidhi',
          legalRegime: 'NIDHI_RULES_2014_AMENDED_2022',
          sourceRegister: buildVerifiedSourceRegister('Nidhi (Amendment) Rules 2022'),
          evidenceHash: computeSyntheticFixtureDigest('DEMO-POL-V2-PENDING', { versionCode: 'DEMO-POL-V2-PENDING', regime: 'NIDHI_RULES_2014_AMENDED_2022' }),
          appliesFrom: new Date(Date.UTC(now.getUTCFullYear() + 3, 0, 1)),
          appliesUntil: new Date(Date.UTC(now.getUTCFullYear() + 4, 11, 31)),
          makerId: demoMaker.id,
          makerBranchId: hoBranch.id,
        },
      });
    }

    const bankCoa = await tx.account.findUnique({ where: { tenantId_code: { tenantId, code: '1201' } }, select: { id: true } });
    if (!bankCoa) throw new Error('NIDHI_DEMO_BANK_COA_MISSING');
    const bankAccount = await tx.bankAccount.upsert({
      where: { tenantId_appType_accountNo: { tenantId, appType: NIDHI_APP_TYPE, accountNo: '999900001201' } },
      update: { isActive: true, ledgerAccountId: bankCoa.id },
      create: {
        tenantId,
        appType: NIDHI_APP_TYPE,
        branchId: hoBranch.id,
        name: 'Navodaya Demo Settlement Bank',
        bankName: 'Synthetic Reserve Bank',
        accountNo: '999900001201',
        ifsc: 'SYNT0001201',
        ledgerAccountId: bankCoa.id,
        openingBalance: '2500000.00',
        openingAsOf: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)),
        isActive: true,
      },
    });
    const statement =
      (await tx.bankStatement.findFirst({ where: { bankAccountId: bankAccount.id, fileName: 'hosted-demo-statement.csv' } })) ??
      (await tx.bankStatement.create({
        data: {
          bankAccountId: bankAccount.id,
          fileName: 'hosted-demo-statement.csv',
          fileFormat: 'csv',
          statementFrom: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)),
          statementTo: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)),
          openingBalance: '2500000.00',
          closingBalance: '2500000.00',
          importedById: demoChecker.id,
        },
      }));

    return {
      hoBranch,
      southBranch,
      demoAdmin,
      demoMaker,
      demoChecker,
      demoTeller,
      demoViewer,
      policyVersion,
      accounting,
      statement,
    };
  });

  const makerActor: NidhiPolicyActor = {
    tenantId,
    appType: NIDHI_APP_TYPE,
    branchId: bootstrap.hoBranch.id,
    userId: bootstrap.demoMaker.id,
    role: bootstrap.demoMaker.role,
  };
  const checkerActor: NidhiPolicyActor = {
    tenantId,
    appType: NIDHI_APP_TYPE,
    branchId: bootstrap.hoBranch.id,
    userId: bootstrap.demoChecker.id,
    role: bootstrap.demoChecker.role,
  };
  const { matrix } = buildSandboxLedgerMatrixSummary();
  const today = formatBusinessDate(new Date());
  const rule14RefDate = computeRule14ReferenceDate(today);
  const validUntil = new Date(Date.now() + 7 * 86_400_000);

  // Seed WP29 statutory regulatory source library, clause bundle, and company applicability profile
  const sourceArtifactIdByCode = new Map<string, string>();
  for (const src of REGULATORY_SOURCE_INVENTORY) {
    let art = await prisma.nidhiRegulatorySourceArtifact.findFirst({
      where: { tenantId, appType: NIDHI_APP_TYPE, sourceCode: src.sourceCode },
      orderBy: { revision: 'desc' },
    });
    if (!art && !src.isPortalOnly && src.sourceClass !== 'DISCOVERY_PORTAL' && src.sourceClass !== 'SECONDARY_LOCATOR') {
      const syntheticPdf = Buffer.from(
        `%PDF-1.4\n% WP29 Synthetic Archive Fixture for ${src.sourceCode} (${src.notificationNumber})\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n`,
        'utf8',
      );
      art = await importRegulatorySourceArtifact(makerActor, {
        sourceCode: src.sourceCode,
        title: src.title,
        issuer: src.issuer,
        notificationNumber: src.notificationNumber,
        language: 'en',
        sourceClass: src.sourceClass,
        notificationDate: src.notificationDate,
        publicationDate: src.notificationDate,
        commencementDate: src.commencementDate,
        originalUrl: src.originalUrl,
        finalUrl: src.originalUrl,
        httpStatus: 200,
        contentType: 'application/pdf',
        contentBase64: syntheticPdf.toString('base64'),
        pageCount: 1,
        verifiedPages: [{ page: 1, label: 'Notification Header', excerpt: src.title }],
      });
      art = await reviewRegulatorySourceArtifact(checkerActor, {
        artifactId: art.id,
        reviewState: 'SIMULATION_REVIEWED',
        reviewerRole: 'COMPLIANCE_CHECKER',
        reviewNotes: 'Sandbox seeded simulation review; external CA/CS/legal sign-off remains pending.',
      });
    }
    if (art) sourceArtifactIdByCode.set(src.sourceCode, art.id);
  }

  const existingBundle = await prisma.nidhiRegulatoryBundle.findFirst({
    where: { tenantId, appType: NIDHI_APP_TYPE, bundleCode: 'BUNDLE-NIDHI-2024-SIM-V1' },
  });
  if (!existingBundle) {
    const revIds: string[] = [];
    for (const seedClause of STARTER_STATUTORY_CLAUSES) {
      let rev = await prisma.nidhiStatutoryClauseRevision.findFirst({
        where: { tenantId, appType: NIDHI_APP_TYPE, clauseCode: seedClause.clauseCode, revision: 1 },
      });
      if (!rev) {
        rev = await proposeClauseRevision(makerActor, {
          clauseCode: seedClause.clauseCode,
          legacyGroup: seedClause.legacyGroup,
          controlClass: seedClause.controlClass,
          executionMode: seedClause.executionMode,
          citation: seedClause.citation,
          title: seedClause.title,
          paraphrase: seedClause.paraphrase,
          sourceArtifactId: sourceArtifactIdByCode.get(seedClause.sourceCode) ?? null,
          sourceCode: seedClause.sourceCode,
          sourcePage: seedClause.sourcePage,
          effectiveFrom: seedClause.effectiveFrom,
          effectiveTo: seedClause.effectiveTo,
          applicableCohorts: seedClause.applicableCohorts,
          commands: seedClause.commands.length > 0 ? seedClause.commands : ['admitMember'],
          handlerKey: seedClause.handlerKey,
          handlerVersion: seedClause.handlerVersion,
          parameters: seedClause.parameters,
          evidenceContract: seedClause.evidenceContract,
        });
      }
      if (rev.reviewStatus === 'DRAFT_REVIEW_REQUIRED') {
        rev = await reviewClauseRevision(checkerActor, {
          clauseRevisionId: rev.id,
          reviewStatus: 'SIMULATION_REVIEWED',
        });
      }
      revIds.push(rev.id);
    }
    await publishRegulatoryBundle(checkerActor, {
      bundleCode: 'BUNDLE-NIDHI-2024-SIM-V1',
      title: 'Nidhi Rules 2014–2024 Statutory Bundle (Simulation Reviewed)',
      legalRegime: 'NIDHI_RULES_2014_2024',
      effectiveFrom: '2014-04-01',
      clauseRevisionIds: revIds,
      publishMode: 'PUBLISHED_SANDBOX',
    });
  }

  const existingAppProfile = await prisma.nidhiCompanyApplicabilityProfile.findFirst({
    where: { tenantId, appType: NIDHI_APP_TYPE, approvedAt: { not: null } },
  });
  if (!existingAppProfile) {
    const draftProf = await proposeCompanyApplicabilityProfile(makerActor, {
      legalName: 'Navodaya Nidhi Limited (Synthetic Sandbox)',
      incorporationDate: '2017-06-15',
      declarationStatus: 'DECLARED',
      gazetteReference: 'G.S.R. 258(E) DEMO-2019',
      gazetteDate: '2019-09-01',
      commencementVerified: true,
      fitAndProperVerified: true,
      operatingStatus: 'SANDBOX_ACTIVE',
      registeredState: 'Tamil Nadu',
      registeredDistrict: 'Chennai',
      threeConsecutiveProfitYears: true,
      auditedDepositTotal: '45000000.00',
      auditedStatementDate: today,
      auditedPaidUpCapital: '1500000.00',
      auditedFreeReserves: '3000000.00',
      accumulatedLosses: '0.00',
      intangibleAssets: '0.00',
      priorYearDividendPct: '12.00',
      externalDepositRateCapPct: '12.50',
      externalRateSourceRef: 'SRC-RBI-NBFC (Simulation Reviewed)',
      highestOfferedDepositRatePct: '10.00',
      savingsBenchmarkRatePct: '3.50',
      fieldCollectionPermitted: false,
      isSyntheticTraining: true,
      effectiveFrom: '2017-06-15',
      governanceRecordsJson: {
        isPublicCompany: true,
        hasPreferenceShares: false,
        reviewedServicingAuthorized: true,
        directorAuditorCompliant: true,
        statutoryFilingsUpToDate: true,
        approvedWorkingDays: [rule14RefDate, today],
        historicalDepositsByDate: { [rule14RefDate]: '4000000.00' },
        eligibleUnencumberedReserve: '500000.00',
        reserveExcludesEncumbered: true,
      },
    });
    await approveCompanyApplicabilityProfile(checkerActor, draftProf.id);
  }

  const ensureDecision = async (
    command: Parameters<typeof recordSandboxPolicyDecision>[1]['command'],
    subjectRef: string,
    decisionRef: string,
  ) => {
    const existing = await prisma.nidhiPolicyDecision.findFirst({
      where: {
        tenantId,
        appType: NIDHI_APP_TYPE,
        branchId: bootstrap.hoBranch.id,
        command,
        subjectRef,
        decisionRef,
      },
    });
    if (existing) return existing;
    const requiredRules = commandRules[command] as readonly string[];
    const scopedRules = Object.fromEntries(requiredRules.map((rule) => [rule, 'PASS' as const]));
    const saved = await recordSandboxPolicyDecision(makerActor, {
      decisionRef,
      command,
      subjectRef,
      facts: {
        tenantId,
        appType: NIDHI_APP_TYPE,
        branchId: bootstrap.hoBranch.id,
        subjectId: subjectRef,
        ref: `facts-${decisionRef.slice(0, 24)}`,
        command,
        policyVersionId: bootstrap.policyVersion.id,
        observedAt: new Date(Date.now() - 60_000),
        validUntil,
        existingObligation: true,
        rules: scopedRules,
      },
    });
    const evaluation = saved.evaluation as { status?: string; reason?: string };
    if (evaluation.status !== 'ALLOW') {
      throw new Error(`NIDHI_DEMO_POLICY_DECISION_HELD:${command}:${evaluation.reason ?? 'UNKNOWN'}`);
    }
    const statEval = await evaluateStatutoryCompliance(makerActor, {
      command,
      subjectRef,
      stage: 'EXECUTE',
      existingObligation: true,
    });
    await prisma.$transaction((tx) =>
      persistEvaluationSnapshotInTx(tx, {
        actor: makerActor,
        evaluation: statEval,
        policyDecisionId: saved.id,
        payloadHash: computeSyntheticFixtureDigest('DEMO_DECISION_SEED', { command, subjectRef, decisionRef }),
        stage: 'EXECUTE',
        subjectRef,
        makerId: makerActor.userId,
        checkerId: checkerActor.userId,
      }),
    );
    return saved;
  };

  const ensureLine = async (reference: string, debit: string, credit: string, description: string) => {
    const existing = await prisma.bankStatementLine.findFirst({
      where: { statementId: bootstrap.statement.id, reference },
    });
    if (existing) return existing;
    return prisma.bankStatementLine.create({
      data: {
        statementId: bootstrap.statement.id,
        postingDate: new Date(`${today}T00:00:00.000Z`),
        reference,
        description,
        debit,
        credit,
      },
    });
  };

  // Seed Members, Shares, Deposit Limits & Products, FD, RD, Loan, Teller Session idempotently
  const cust1 = await prisma.customer.upsert({
    where: { tenantId_customerCode: { tenantId, customerCode: 'DEMO-CIF-001' } },
    update: { status: 'active', deletedAt: null, kycStatus: 'verified' },
    create: {
      tenantId,
      appType: NIDHI_APP_TYPE,
      branchId: bootstrap.hoBranch.id,
      customerCode: 'DEMO-CIF-001',
      name: 'Ananya Krishnan (Synthetic)',
      phone: '9000001001',
      kycStatus: 'verified',
      kycVerifiedAt: new Date(Date.now() - 3_600_000),
      kycVerifiedById: checkerActor.userId,
      status: 'active',
    },
  });
  const cust2 = await prisma.customer.upsert({
    where: { tenantId_customerCode: { tenantId, customerCode: 'DEMO-CIF-002' } },
    update: { status: 'active', deletedAt: null, kycStatus: 'verified' },
    create: {
      tenantId,
      appType: NIDHI_APP_TYPE,
      branchId: bootstrap.hoBranch.id,
      customerCode: 'DEMO-CIF-002',
      name: 'Karthik Subramanian (Synthetic)',
      phone: '9000001002',
      kycStatus: 'verified',
      kycVerifiedAt: new Date(Date.now() - 3_600_000),
      kycVerifiedById: checkerActor.userId,
      status: 'active',
    },
  });

  let shareTerms = await prisma.nidhiShareTerms.findFirst({
    where: {
      tenantId,
      appType: NIDHI_APP_TYPE,
      branchId: bootstrap.hoBranch.id,
      policyVersionId: bootstrap.policyVersion.id,
    },
    orderBy: [{ revisionNumber: 'desc' }, { createdAt: 'desc' }],
  });
  if (!shareTerms) {
    shareTerms = await proposeNidhiShareTerms(makerActor, {
      policyVersionId: bootstrap.policyVersion.id,
      nominalValue: '10.00',
      minimumAdmissionShares: 0,
      minimumFdShares: 10,
      minimumRdShares: 10,
      minimumSavingsShares: 1,
      minimumAge: 18,
      sharePaymentCondition: 'NONE_AT_ADMISSION',
      isSyntheticTraining: true,
      evidenceHash: computeSyntheticFixtureDigest('DEMO_SHARE_TERMS', { nominalValue: '10.00', minimumFdShares: 10, minimumRdShares: 10 }),
    });
  }
  if (!shareTerms.approvedAt) {
    const dec = await ensureDecision('approveShareTerms', shareTerms.id, shareTermsIntent(makerActor, shareTerms));
    shareTerms = await approveNidhiShareTerms(checkerActor, shareTerms.id, dec.id);
  }

  // Enable guided membership onboarding & reviewed synthetic KYC document policy (MEM-AC-01..56)
  const onboardingPolicyJson = {
    requireAddress: false,
    requireEmail: false,
    requireIntroducer: false,
    allowNominationDeferral: true,
    nomineeAdultAge: 18,
    memberNumberPrefix: 'DEMO-MEM',
    documents: [{ key: 'identity', types: ['PAN', 'PASSPORT', 'AADHAAR_LAST4'], required: true }],
  };
  const onboardingPolicyDigest = createHash('sha256').update(JSON.stringify(onboardingPolicyJson)).digest('hex');
  await prisma.appSetting.upsert({
    where: { tenantId_key: { tenantId, key: NIDHI_ONBOARDING_FLAG } },
    update: { value: '1', group: 'features' },
    create: { tenantId, key: NIDHI_ONBOARDING_FLAG, value: '1', group: 'features' },
  });
  await prisma.appSetting.upsert({
    where: { tenantId_key: { tenantId, key: NIDHI_ONBOARDING_POLICY_PREFIX + bootstrap.policyVersion.id } },
    update: { value: JSON.stringify(onboardingPolicyJson), group: 'nidhi_synthetic_test' },
    create: {
      tenantId,
      key: NIDHI_ONBOARDING_POLICY_PREFIX + bootstrap.policyVersion.id,
      value: JSON.stringify(onboardingPolicyJson),
      group: 'nidhi_synthetic_test',
    },
  });

  const syntheticPng = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64',
  );
  const ensureOnboardingCase = async (
    cust: { id: string; customerCode: string; name: string; phone: string }, panRef: string, pendingReview = false,
  ) => {
    const existingCase = await prisma.nidhiOnboardingCase.findFirst({
      where: { tenantId, appType: NIDHI_APP_TYPE, branchId: bootstrap.hoBranch.id, customerId: cust.id },
      orderBy: { createdAt: 'desc' },
    });
    if (existingCase) return existingCase;

    const prepared = await prepareEncryptedEvidence(syntheticPng, 'image/png');
    const verifiedAt = new Date(Date.now() - 3_600_000);
    const submittedAt = new Date(Date.now() - 7_200_000);
    return prisma.$transaction(async (tx) => {
      const onboardingCase = await tx.nidhiOnboardingCase.create({
        data: {
          tenantId,
          appType: NIDHI_APP_TYPE,
          branchId: bootstrap.hoBranch.id,
          caseRef: `APP-${cust.customerCode}`,
          kind: 'ADMISSION',
          stage: pendingReview ? 'KYC_REVIEW_REQUIRED' : 'ADMITTED',
          activeCustomerId: pendingReview ? cust.id : null,
          customerId: cust.id,
          makerId: makerActor.userId,
          personName: cust.name,
          revisionNo: 1,
          version: 3,
        },
      });
      const storedEv = await storeEncryptedEvidenceInTx(
        tx,
        {
          tenantId,
          appType: NIDHI_APP_TYPE,
          branchId: bootstrap.hoBranch.id,
          category: 'KYC',
          subjectRef: onboardingCase.id,
          revision: `onboarding-${cust.customerCode.toLowerCase()}`,
        },
        makerActor.userId,
        prepared,
      );
      const rev = await tx.nidhiOnboardingRevision.create({
        data: {
          caseId: onboardingCase.id,
          number: 1,
          policyId: bootstrap.policyVersion.id,
          policyDigest: onboardingPolicyDigest,
          termsId: shareTerms!.id,
          snapshotDigest: computeSyntheticFixtureDigest('DEMO_ONBOARDING_SNAPSHOT', { customerId: cust.id }),
          data: {
            personal: { name: cust.name, birthDate: '1990-05-15', applicantType: 'individual' },
            contact: { phone: cust.phone, email: '', address: '', city: '', region: '', postalCode: '', correspondence: '' },
            membership: { acknowledgedTermsId: shareTerms!.id, nominationDeclinedReason: 'Demo nominee recorded.' },
          },
        },
      });
      await tx.nidhiOnboardingDocument.create({
        data: {
          revisionId: rev.id,
          requirement: 'identity',
          documentType: 'PAN',
          reference: encryptField(panRef),
          expiresOn: null,
          evidenceId: storedEv.id,
          evidenceDigest: storedEv.checksumSha256,
          evidenceVersion: `onboarding-${cust.customerCode.toLowerCase()}`,
          fileName: `TRAINING ONLY - ${cust.customerCode}-pan.png`,
          scanner: prepared.scanner,
          scannedAt: verifiedAt,
        },
      });
      await tx.nidhiOnboardingRevision.update({
        where: { id: rev.id },
        data: { submittedAt, submittedBy: makerActor.userId },
      });
      if (pendingReview) return onboardingCase;
      await tx.nidhiOnboardingEvent.create({
        data: {
          caseId: onboardingCase.id,
          revisionId: rev.id,
          action: 'KYC_VERIFIED',
          actorId: checkerActor.userId,
          actorRole: checkerActor.role,
          createdAt: verifiedAt,
          detail: { outcome: 'verify', remarks: 'Synthetic training KYC evidence independently reviewed.' },
        },
      });
      await tx.customer.update({
        where: { id: cust.id },
        data: { kycStatus: 'verified', kycMethod: 'manual_onboarding_review', kycVerifiedAt: verifiedAt, kycVerifiedById: checkerActor.userId },
      });
      return onboardingCase;
    });
  };

  const case1 = await ensureOnboardingCase(cust1, 'DEMOP0001A');
  const case2 = await ensureOnboardingCase(cust2, 'DEMOP0002B');

  // Seed one legacy verified-without-evidence customer so MEM-AC-44 remediation UX can be inspected immediately
  await prisma.customer.upsert({
    where: { tenantId_customerCode: { tenantId, customerCode: 'DEMO-CIF-LEGACY' } },
    update: { status: 'active', deletedAt: null, kycStatus: 'verified', kycMethod: null },
    create: {
      tenantId,
      appType: NIDHI_APP_TYPE,
      branchId: bootstrap.hoBranch.id,
      customerCode: 'DEMO-CIF-LEGACY',
      name: 'Legacy Verified Without Evidence (Synthetic)',
      phone: '9000001099',
      kycStatus: 'verified',
      kycMethod: null,
      kycVerifiedAt: new Date(Date.now() - 86_400_000 * 30),
      kycVerifiedById: checkerActor.userId,
      status: 'active',
    },
  });

  const ensureMemberWithShares = async (customerId: string, memberNumber: string, shareKey: string, certSerial: string, onboardingCaseId?: string) => {
    let profileRow = await prisma.nidhiMemberProfile.findUnique({ where: { customerId } });
    if (!profileRow) {
      const occupied = await prisma.nidhiMemberProfile.findFirst({
        where: { tenantId, appType: NIDHI_APP_TYPE, memberNumber },
        select: { id: true },
      });
      profileRow = await submitNidhiMembership(makerActor, {
        customerId,
        memberNumber: occupied ? `hosted-${memberNumber}` : memberNumber,
        applicantType: 'individual',
        dateOfBirth: '1990-05-15',
        evidenceHash: computeSyntheticFixtureDigest('DEMO_MEMBER_KYC', { memberNumber }),
      });
    }
    if (profileRow.membershipStatus !== 'approved') {
      const dec = await ensureDecision('admitMember', profileRow.id, memberAdmissionIntent(makerActor, profileRow, shareTerms!));
      if (onboardingCaseId) {
        const wf = await prisma.nidhiWorkflowRequest.upsert({
          where: {
            tenantId_appType_branchId_idempotencyKey: {
              tenantId,
              appType: NIDHI_APP_TYPE,
              branchId: bootstrap.hoBranch.id,
              idempotencyKey: `demo-admit-${memberNumber}`,
            },
          },
          update: { policyDecisionId: dec.id, stage: 'EXECUTED', executionStatus: 'POSTED' },
          create: {
            tenantId,
            appType: NIDHI_APP_TYPE,
            branchId: bootstrap.hoBranch.id,
            operationKind: 'admitMember',
            businessRef: `APP-${memberNumber.toUpperCase()}`,
            subjectRef: profileRow.id,
            subjectLabel: memberNumber,
            memberName: memberNumber,
            stage: 'EXECUTED',
            executionStatus: 'POSTED',
            revision: 3,
            idempotencyKey: `demo-admit-${memberNumber}`,
            payloadHash: computeSyntheticFixtureDigest('DEMO_ADMIT_WF', { memberId: profileRow.id }),
            payloadJson: { kind: 'admitMember', memberId: profileRow.id },
            checksJson: [],
            policyVersionId: bootstrap.policyVersion.id,
            policyDecisionId: dec.id,
            makerId: makerActor.userId,
            checkerId: checkerActor.userId,
            correlationId: `demo-corr-${memberNumber}`,
            submittedAt: new Date(Date.now() - 3_600_000),
            reviewedAt: new Date(Date.now() - 1_800_000),
            executedAt: new Date(Date.now() - 900_000),
          },
        });
        const pendingMemberId = profileRow.id;
        await prisma.nidhiOnboardingCase.update({
          where: { id: onboardingCaseId },
          data: { memberId: pendingMemberId, workflowId: wf.id },
        });
        profileRow = await runNidhiLedgerTransaction((tx) =>
          approveNidhiMembershipInTx(tx, checkerActor, pendingMemberId, dec.id, onboardingCaseId),
        );
      } else {
        profileRow = await approveNidhiMembership(checkerActor, profileRow.id, dec.id);
      }
    }
    const existingNominee = await prisma.nidhiMemberNominee.findFirst({ where: { memberProfileId: profileRow.id } });
    if (!existingNominee) {
      const nominees = await proposeNidhiNominees(makerActor, profileRow.id, {
        revision: 'demo-nom-v1',
        effectiveFrom: today,
        evidenceHash: computeSyntheticFixtureDigest('DEMO_NOMINEE', { memberNumber, revision: 'demo-nom-v1' }),
        nominees: [{ nomineeRef: `nom-${memberNumber}`, relationship: 'spouse', sharePct: '100.00', minor: false }],
      });
      const dec = await ensureDecision('verifyNominees', profileRow.id, nomineeRevisionIntent(makerActor, profileRow.id, nominees));
      await verifyNidhiNominees(checkerActor, profileRow.id, 'demo-nom-v1', dec.id);
    }
    const app = await requestNidhiShares(makerActor, { memberId: profileRow.id, shareCount: 20, idempotencyKey: shareKey });
    if (!app.subscriptionEventId) {
      const draft = shareSubscriptionDraft(app, today);
      const dec = await ensureDecision('allotShares', draft.subjectRef, nidhiPostingIntentRef(makerActor, matrix, draft));
      const line = await ensureLine(draft.sourceRef, '0.00', app.totalAmount.toFixed(2), `Share subscription ${memberNumber}`);
      await postNidhiShareSubscription(checkerActor, matrix, app.id, today, dec.id, line.id);
    }
    const existingAllotment = await prisma.nidhiShareAllotment.findUnique({ where: { applicationId: app.id } });
    let allotment = existingAllotment;
    if (!allotment) {
      const resolution = computeSyntheticFixtureDigest('DEMO_SHARE_ALLOTMENT_RES', { memberNumber, shareKey });
      const draft = shareAllotmentDraft(app, today, resolution);
      const dec = await ensureDecision('allotShares', draft.subjectRef, nidhiPostingIntentRef(makerActor, matrix, draft));
      allotment = await allotNidhiShares(checkerActor, matrix, app.id, today, resolution, dec.id);
    }
    await issueOrReprintNidhiShareCertificate(checkerActor, {
      allotmentId: allotment.id,
      serialNumber: certSerial,
      templateVersion: 'CERT-DEMO-V1',
    });
    return profileRow;
  };

  const member1 = await ensureMemberWithShares(cust1.id, 'demo-mem-001', 'demo-share-001', 'cert-demo-001', case1.id);
  const member2 = await ensureMemberWithShares(cust2.id, 'demo-mem-002', 'demo-share-002', 'cert-demo-002', case2.id);
  await prisma.nidhiOnboardingCase.update({ where: { id: case1.id }, data: { memberId: member1.id } });
  await prisma.nidhiOnboardingCase.update({ where: { id: case2.id }, data: { memberId: member2.id } });

  let depLimits = await prisma.nidhiDepositLimits.findFirst({
    where: { tenantId, appType: NIDHI_APP_TYPE, branchId: bootstrap.hoBranch.id, policyVersionId: bootstrap.policyVersion.id },
  });
  if (!depLimits) {
    depLimits = await proposeNidhiDepositLimits(makerActor, {
      policyVersionId: bootstrap.policyVersion.id,
      minimumFdMonths: 6,
      minimumRdMonths: 12,
      maximumMonths: 60,
      maximumRate: '12.50',
      maximumDepositLiability: '10000000.00',
      evidenceHash: computeSyntheticFixtureDigest('DEMO_DEPOSIT_LIMITS', { maximumDepositLiability: '10000000.00' }),
    });
  }
  if (!depLimits.approvedAt) {
    const dec = await ensureDecision('approveDepositLimits', depLimits.id, depositLimitsIntent(makerActor, depLimits));
    depLimits = await approveNidhiDepositLimits(checkerActor, depLimits.id, dec.id);
  }

  const ensureProduct = async (code: string, kind: 'FD' | 'RD') => {
    const existingVer = await prisma.nidhiDepositProductVersion.findFirst({
      where: {
        tenantId,
        appType: NIDHI_APP_TYPE,
        branchId: bootstrap.hoBranch.id,
        product: { code, kind },
        approvedAt: { not: null },
      },
    });
    if (existingVer) return existingVer;
    const baseTerms = {
      currency: 'INR' as const,
      minimumMonths: kind === 'FD' ? 6 : 12,
      maximumMonths: 60,
      minimumAmount: '1000.00',
      maximumAmount: '1000000.00',
      rateBands: [{ minMonths: kind === 'FD' ? 6 : 12, maxMonths: 60, minAmount: '1000.00', maxAmount: '1000000.00', annualRate: kind === 'FD' ? '9.00' : '8.50' }],
      calculation: 'SIMPLE_ACTUAL_365' as const,
      rounding: 'HALF_UP' as const,
      contributionFrequency: kind === 'FD' ? ('LUMP_SUM' as const) : ('MONTHLY' as const),
      firstContribution: 'OPENING' as const,
      payoutFrequency: 'MATURITY' as const,
      monthEnd: 'CLAMP' as const,
      calendar: { version: 'cal-demo-v1', nonWorkingWeekdays: [0], holidays: [], maturityShift: 'NONE' as const, contributionHolidays: 'INCLUDE' as const },
      partialContributions: kind === 'RD',
      earlyContributions: kind === 'RD',
      lateContributions: kind === 'RD',
      closurePolicyRef: 'demo-closure-v1',
      taxPolicyRef: 'demo-tax-v1',
      disclosureVersionRef: 'demo-disc-v1',
    };
    const proposed = await proposeNidhiDepositProduct(makerActor, {
      code,
      kind,
      versionCode: `${code}-v1`,
      effectiveFrom: today,
      effectiveTo: '2099-12-31',
      evidenceHash: computeSyntheticFixtureDigest(`DEMO_DEP_PROD_${code}`, { code, kind }),
      terms: baseTerms,
    });
    const dec = await ensureDecision('publishDepositProduct', proposed.id, depositProductIntent(makerActor, proposed, code, kind));
    return approveNidhiDepositProduct(checkerActor, proposed.id, dec.id);
  };

  const baseFdProduct = await ensureProduct('demo-fd', 'FD');
  await ensureProduct('demo-rd', 'RD');

  // Seed FD Account (100,000) & fund it
  let fdAccount = await prisma.nidhiDepositAccount.findUnique({
    where: { tenantId_appType_branchId_requestKey: { tenantId, appType: NIDHI_APP_TYPE, branchId: bootstrap.hoBranch.id, requestKey: 'demo-fd-acc-001' } },
  });
  if (!fdAccount) {
    const q = await quoteNidhiDeposit(makerActor, 'demo-fd', { openedOn: today, tenureMonths: 12, amount: '100000.00' });
    fdAccount = await applyNidhiDepositAccount(makerActor, {
      requestKey: 'demo-fd-acc-001',
      memberId: member1.id,
      productCode: 'demo-fd',
      openedOn: today,
      amount: '100000.00',
      tenureMonths: 12,
      quoteHash: q.quoteHash,
      evidenceHash: computeSyntheticFixtureDigest('DEMO_FD_APP', { requestKey: 'demo-fd-acc-001', amount: '100000.00' }),
    });
  }
  if (fdAccount.status === 'approval_pending') {
    const dec = await ensureDecision('openDeposit', fdAccount.id, depositAccountAdmissionIntent(makerActor, fdAccount));
    fdAccount = await approveNidhiDepositAccount(checkerActor, fdAccount.id, dec.id);
  }
  if (fdAccount.status === 'funding_pending') {
    const draft = fixedDepositFundingDraft(fdAccount);
    const dec = await ensureDecision('openDeposit', fdAccount.id, nidhiPostingIntentRef(makerActor, matrix, draft));
    const line = await ensureLine(draft.sourceRef, '0.00', fdAccount.contractedAmount.toFixed(2), 'Synthetic FD funding');
    await fundNidhiFixedDeposit(checkerActor, matrix, fdAccount.id, dec.id, line.id);
    fdAccount = await prisma.nidhiDepositAccount.findUniqueOrThrow({ where: { id: fdAccount.id } });
  }

  // Seed RD Account (2,000/month) & post first instalment
  let rdAccount = await prisma.nidhiDepositAccount.findUnique({
    where: { tenantId_appType_branchId_requestKey: { tenantId, appType: NIDHI_APP_TYPE, branchId: bootstrap.hoBranch.id, requestKey: 'demo-rd-acc-001' } },
  });
  if (!rdAccount) {
    const q = await quoteNidhiDeposit(makerActor, 'demo-rd', { openedOn: today, tenureMonths: 12, amount: '2000.00' });
    rdAccount = await applyNidhiDepositAccount(makerActor, {
      requestKey: 'demo-rd-acc-001',
      memberId: member1.id,
      productCode: 'demo-rd',
      openedOn: today,
      amount: '2000.00',
      tenureMonths: 12,
      quoteHash: q.quoteHash,
      evidenceHash: computeSyntheticFixtureDigest('DEMO_RD_APP', { requestKey: 'demo-rd-acc-001', amount: '2000.00' }),
    });
  }
  if (rdAccount.status === 'approval_pending') {
    const dec = await ensureDecision('openDeposit', rdAccount.id, depositAccountAdmissionIntent(makerActor, rdAccount));
    rdAccount = await approveNidhiDepositAccount(checkerActor, rdAccount.id, dec.id);
  }
  if (rdAccount.status === 'funding_pending') {
    const firstInstallment = await prisma.nidhiDepositInstallment.findFirstOrThrow({
      where: { accountId: rdAccount.id },
      orderBy: { sequence: 'asc' },
    });
    const receipt = { accountId: rdAccount.id, requestKey: 'demo-rd-inst-001', valueDate: today, amount: '2000.00', mode: 'BRANCH_CASH' as const };
    const draft = recurringDraft(receipt, [{ installmentId: firstInstallment.id, amount: '2000.00' }]);
    const dec = await ensureDecision('acceptDeposit', rdAccount.id, nidhiPostingIntentRef(makerActor, matrix, draft));
    await prisma.$transaction((tx) => postNidhiRecurringReceiptInTx(tx, checkerActor, matrix, receipt, dec.id), {
      isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
    });
  }

  let capture;
  if (captureFixture) {
    const { seedOnboardingCapturePolicies } = await import('./nidhi-onboarding-fixture');
    await seedOnboardingCapturePolicies(makerActor, checkerActor, today, bootstrap.policyVersion.id);
    if (!await prisma.nidhiDepositProductVersion.findFirst({
      where: { tenantId, appType: NIDHI_APP_TYPE, branchId: bootstrap.hoBranch.id, product: { code: 'capture-fd-review-scheme' } },
    })) {
      const pendingScheme = await saveDepositSchemeDraft(makerActor, {
        code: 'capture-fd-review-scheme', name: 'Synthetic FD Scheme Review', kind: 'FD', versionCode: 'capture-v1',
        effectiveFrom: today, effectiveThrough: '2099-12-30', terms: depositTerms.parse(baseFdProduct.terms),
      });
      await submitDepositSchemeVersion(makerActor, pendingScheme.id);
    }
    const reviewCustomer = await prisma.customer.upsert({
      where: { tenantId_customerCode: { tenantId, customerCode: 'DEMO-REVIEW' } },
      update: {},
      create: {
        tenantId, appType: NIDHI_APP_TYPE, branchId: bootstrap.hoBranch.id, customerCode: 'DEMO-REVIEW',
        name: 'Synthetic KYC Review', phone: '9000000807', status: 'active',
      },
    });
    const reviewCase = await ensureOnboardingCase(reviewCustomer, 'DEMOP0003C', true);
    const stageDeposit = async (requestKey: string, amount: string, approve: boolean) => {
      const existing = await prisma.nidhiDepositAccount.findUnique({
        where: { tenantId_appType_branchId_requestKey: { tenantId, appType: NIDHI_APP_TYPE, branchId: bootstrap.hoBranch.id, requestKey } },
      });
      const quote = await quoteNidhiDeposit(makerActor, 'demo-fd', { openedOn: today, tenureMonths: 12, amount });
      const account = existing ?? await applyNidhiDepositAccount(makerActor, {
        requestKey, memberId: member2.id, productCode: 'demo-fd', openedOn: today, amount, tenureMonths: 12,
        quoteHash: quote.quoteHash, evidenceHash: computeSyntheticFixtureDigest('CAPTURE_DEPOSIT', { requestKey }),
      });
      if (!approve || account.status !== 'approval_pending') return account;
      const decision = await ensureDecision('openDeposit', account.id, depositAccountAdmissionIntent(makerActor, account));
      return approveNidhiDepositAccount(checkerActor, account.id, decision.id);
    };
    const review = await stageDeposit('capture-fd-review', '5000.00', false);
    const funding = await stageDeposit('capture-fd-funding', '7500.00', true);
    await issueOrReprintFdCertificate(makerActor, { accountId: fdAccount.id });
    await issueOrReprintFdCertificate(makerActor, { accountId: rdAccount.id });
    const savingsNumber = 'SAV-CAPTURE-001';
    const existingSavings = await prisma.nidhiSavingsAccount.findFirst({
      where: { tenantId, appType: NIDHI_APP_TYPE, branchId: bootstrap.hoBranch.id, accountNumber: savingsNumber },
    });
    if (!existingSavings) {
      const end = new Date(`${today}T00:00:00.000Z`);
      end.setUTCFullYear(end.getUTCFullYear() + 1);
      const savings = await saveSavingsSchemeDraft(makerActor, {
        schemeCode: 'capture-savings', name: 'Synthetic Member Savings', effectiveFrom: today,
        effectiveTo: end.toISOString().slice(0, 10), minOpeningBalance: '500.00',
        evidenceHash: computeSyntheticFixtureDigest('CAPTURE_SAVINGS_SCHEME', { today }),
      });
      await submitSavingsSchemeVersion(makerActor, savings.id);
      await reviewSavingsSchemeVersion(checkerActor, { schemeVersionId: savings.id, decision: 'APPROVE' });
      // The savings posting adapter uses its appointed identities for paired posting.
      // Both synthetic identities have the role carried by the server-side posting actor.
      const savedMaker = process.env.NIDHI_POLICY_MAKER_ID;
      const savedChecker = process.env.NIDHI_POLICY_CHECKER_ID;
      process.env.NIDHI_POLICY_MAKER_ID = bootstrap.demoAdmin.id;
      process.env.NIDHI_POLICY_CHECKER_ID = checkerActor.userId;
      try {
        await openSavingsAccount({ ...makerActor, userId: bootstrap.demoAdmin.id, role: bootstrap.demoAdmin.role }, {
          memberProfileId: member1.id, accountNumber: savingsNumber, productCode: 'capture-savings',
          schemeVersionId: savings.id, initialDeposit: '5000.00', businessDate: today,
        });
      } finally {
        if (savedMaker === undefined) delete process.env.NIDHI_POLICY_MAKER_ID;
        else process.env.NIDHI_POLICY_MAKER_ID = savedMaker;
        if (savedChecker === undefined) delete process.env.NIDHI_POLICY_CHECKER_ID;
        else process.env.NIDHI_POLICY_CHECKER_ID = savedChecker;
      }
      await placeOrReleaseSavingsHold(checkerActor, {
        accountNumber: savingsNumber, action: 'PLACE', holdAmount: '500.00',
        reason: 'Synthetic training hold', businessDate: today,
      });
    }
    capture = {
      memberId: member1.id, memberNumber: member1.memberNumber, reviewCaseId: reviewCase.id,
      fdNumber: fdAccount.accountNumber, rdNumber: rdAccount.accountNumber, savingsNumber,
      reviewDepositNumber: review.accountNumber, fundingDepositNumber: funding.accountNumber,
    };
  }

  // Seed Secured Loan (50,000 FD-lien) & fund it
  const existingLoan = await prisma.loan.findUnique({
    where: { tenantId_loanCode: { tenantId, loanCode: 'DEMO-LN-001' } },
  });
  if (!existingLoan) {
    const fdTerms = await prisma.nidhiLendingPolicyTerms.findFirstOrThrow({
      where: { tenantId, appType: NIDHI_APP_TYPE, policyVersionId: bootstrap.policyVersion.id, collateralClass: 'FD_LIEN', approvedAt: { not: null } },
    });
    const loanStartDate = new Date(`${today}T00:00:00.000Z`);
    const sanctionIntent = buildNidhiLoanSanctionIntent(makerActor, {
      loanCode: 'DEMO-LN-001',
      customerId: cust1.id,
      collateralClass: 'FD_LIEN',
      collateralId: fdAccount.id,
      requestedPrincipal: '50000.00',
      tenureMonths: 6,
      annualRatePct: 11.0,
      startDate: loanStartDate,
      lendingTermsId: fdTerms.id,
      policyVersionId: bootstrap.policyVersion.id,
    });
    const sanctionDec = await ensureDecision('sanctionSecuredLoan', 'DEMO-LN-001', sanctionIntent);
    const createdLoan = await prisma.$transaction((tx) =>
      sanctionNidhiSecuredLoanInTx(tx, checkerActor, {
        loanCode: 'DEMO-LN-001',
        customerId: cust1.id,
        collateralClass: 'FD_LIEN',
        collateralId: fdAccount!.id,
        requestedPrincipal: '50000.00',
        tenureMonths: 6,
        annualRatePct: 11.0,
        startDate: loanStartDate,
        lendingTermsId: fdTerms.id,
        policyVersionId: bootstrap.policyVersion.id,
        decisionId: sanctionDec.id,
      }),
    );
    const fundingSourceRef = `demo-loan-fund-${createdLoan.id}`;
    const fundingDraft = buildNidhiLoanFundingDraft(makerActor, matrix, {
      sourceRef: fundingSourceRef,
      sequence: 1,
      businessDate: today,
      loanId: createdLoan.id,
      principal: '50000.00',
    });
    const disbLine = await ensureLine(fundingDraft.draft.sourceRef, '50000.00', '0.00', 'Synthetic FD-lien loan disbursement');
    const fundingApproval = buildNidhiLoanFundingApprovalIntent(makerActor, {
      loanId: createdLoan.id,
      loanCode: createdLoan.loanCode,
      principal: '50000.00',
      collateralClass: 'FD_LIEN',
      collateralId: fdAccount.id,
      sanctionDecisionId: sanctionDec.id,
      settlementLineId: disbLine.id,
      businessDate: today,
    });
    const fundingApprovalDec = await ensureDecision('fundSecuredLoan', createdLoan.id, fundingApproval);
    const fundingLedgerDec = await ensureDecision('fundSecuredLoan', createdLoan.id, fundingDraft.intentReference);
    await prisma.$transaction((tx) =>
      fundNidhiSecuredLoanInTx(tx, checkerActor, matrix, {
        loanId: createdLoan.id,
        sourceRef: fundingSourceRef,
        sequence: 1,
        businessDate: today,
        fundingDecisionId: fundingApprovalDec.id,
        ledgerDecisionId: fundingLedgerDec.id,
        settlementLineId: disbLine.id,
      }),
    );
  }

  // Open Teller Session for today if not open
  const existingTellerSession = await prisma.nidhiTellerSession.findUnique({
    where: {
      tenantId_appType_branchId_businessDate: {
        tenantId,
        appType: NIDHI_APP_TYPE,
        branchId: bootstrap.hoBranch.id,
        businessDate: new Date(`${today}T00:00:00.000Z`),
      },
    },
  });
  if (!existingTellerSession) {
    await prisma.$transaction((tx) =>
      openNidhiTellerSessionInTx(tx, checkerActor, {
        businessDate: today,
        tellerUserId: bootstrap.demoTeller.id,
        openingBalance: '25000.00',
      }),
    );
  }

  // Seed synthetic statutory inputs (one approved, one pending checker review)
  const existingApprovedStat = await prisma.nidhiStatutoryInput.findFirst({
    where: { tenantId, appType: NIDHI_APP_TYPE, sourceDocumentRef: 'SYNTH-CA-CERT-DEMO-01' },
  });
  if (!existingApprovedStat) {
    await prisma.nidhiStatutoryInput.create({
      data: {
        tenantId,
        appType: NIDHI_APP_TYPE,
        asOfDate: new Date(`${today}T00:00:00.000Z`),
        effectiveFrom: new Date(Date.UTC(new Date().getUTCFullYear(), 0, 1)),
        effectiveTo: new Date(Date.UTC(new Date().getUTCFullYear() + 1, 11, 31)),
        paidUpEquityShareCapital: '2500000.00',
        netOwnedFunds: '4500000.00',
        eligibleUnencumberedReserve: '500000.00',
        approvedReserveReferenceDate: new Date(`${rule14RefDate}T00:00:00.000Z`),
        npaGrossAmount: '0.00',
        npaProvisionHeld: '0.00',
        evidenceHash: computeSyntheticFixtureDigest('SYNTH-CA-CERT-DEMO-01', { ref: 'SYNTH-CA-CERT-DEMO-01', nof: '4500000.00' }),
        sourceDocumentRef: 'SYNTH-CA-CERT-DEMO-01',
        caReviewerId: 'SYNTH-CA-001',
        csReviewerId: 'SYNTH-CS-001',
        makerId: bootstrap.demoMaker.id,
        checkerId: bootstrap.demoChecker.id,
        approvedAt: new Date(Date.now() - 1_800_000),
      },
    });
  }
  const existingPendingStat = await prisma.nidhiStatutoryInput.findFirst({
    where: { tenantId, appType: NIDHI_APP_TYPE, sourceDocumentRef: 'SYNTH-CA-CERT-DEMO-02-PENDING' },
  });
  if (!existingPendingStat) {
    await prisma.nidhiStatutoryInput.create({
      data: {
        tenantId,
        appType: NIDHI_APP_TYPE,
        asOfDate: new Date(`${today}T00:00:00.000Z`),
        effectiveFrom: new Date(Date.UTC(new Date().getUTCFullYear(), 0, 1)),
        effectiveTo: new Date(Date.UTC(new Date().getUTCFullYear() + 1, 11, 31)),
        paidUpEquityShareCapital: '2600000.00',
        netOwnedFunds: '4750000.00',
        eligibleUnencumberedReserve: '550000.00',
        approvedReserveReferenceDate: new Date(`${rule14RefDate}T00:00:00.000Z`),
        npaGrossAmount: '0.00',
        npaProvisionHeld: '0.00',
        evidenceHash: computeSyntheticFixtureDigest('SYNTH-CA-CERT-DEMO-02-PENDING', { ref: 'SYNTH-CA-CERT-DEMO-02-PENDING', nof: '4750000.00' }),
        sourceDocumentRef: 'SYNTH-CA-CERT-DEMO-02-PENDING',
        caReviewerId: 'SYNTH-CA-002',
        csReviewerId: 'SYNTH-CS-002',
        makerId: bootstrap.demoMaker.id,
      },
    });
  }

  // Seed one explicit Rule 14 shortfall scenario snapshot & one historical legacy decision for S29-05/S29-07 UI demonstration
  const existingShortfallSnap = await prisma.nidhiComplianceEvaluationSnapshot.findFirst({
    where: { tenantId, appType: NIDHI_APP_TYPE, subjectRef: 'DEMO-SCENARIO-RULE14-SHORTFALL' },
  });
  if (!existingShortfallSnap) {
    const shortfallEval = await evaluateStatutoryCompliance(makerActor, {
      command: 'openDeposit',
      subjectRef: 'DEMO-SCENARIO-RULE14-SHORTFALL',
      stage: 'PREVIEW',
      factOverrides: {
        company: {
          eligibleUnencumberedReserve: '150000.00',
        },
      },
    });
    await prisma.$transaction((tx) =>
      persistEvaluationSnapshotInTx(tx, {
        actor: makerActor,
        evaluation: shortfallEval,
        payloadHash: computeSyntheticFixtureDigest('DEMO-RULE14-SHORTFALL', { refDate: rule14RefDate }),
        stage: 'PREVIEW',
        subjectRef: 'DEMO-SCENARIO-RULE14-SHORTFALL',
        makerId: makerActor.userId,
      }),
    );
  }

  if (captureFixture) {
    const [{ executeScenarioByCode }, phase5] = await Promise.all([
      import('../lib/nidhi/execution/scenarioRunner'), import('../lib/nidhi/phase5Setup'),
    ]);
    const { draftReleaseManifest, recordUatEvidenceRecord, submitReleaseManifest, syncOperationalBlockersFromEvaluation } = phase5;
    const packet = 'GOLD-CAPTURE-001';
    if (!await prisma.appSetting.findUnique({ where: { tenantId_key: { tenantId, key: `nidhi_custody:${packet}` } } })) {
      await intakeGoldOrSilverAppraisal(makerActor, {
        packetBarcode: packet, customerId: cust2.id, metalType: 'GOLD', grossWeightGrams: '30.000', netWeightGrams: '30.000',
        purityKarat: 22, marketRatePerGram: '5000.00', rateSource: 'SYNTHETIC_TRAINING',
        vaultLocation: 'SYNTHETIC-VAULT-1', itemSummary: 'Synthetic gold packet for training',
      });
      await acceptCollateralDualCustody(checkerActor, packet);
    }
    const loan = await prisma.loan.findFirstOrThrow({
      where: { tenantId, appType: NIDHI_APP_TYPE, branchId: bootstrap.hoBranch.id, loanCode: 'DEMO-LN-001' }, select: { id: true },
    });
    await logRecoveryFollowUp(makerActor, {
      caseId: 'CAPTURE-RECOVERY-001', loanId: loan.id, contactedAt: today, templateCode: 'OVERDUE_NOTICE_15D',
      outcome: 'DISPUTE_RAISED', notes: 'Synthetic training follow-up. Hold recovery while the dispute is reviewed.',
    });
    await recordLoanClassificationRun(checkerActor, { loanId: loan.id, asOfDate: today, daysPastDue: 0 }, { deriveCurrent: true });
    const scenarioScope = { tenantId, appType: NIDHI_APP_TYPE, branchId: bootstrap.hoBranch.id, scenarioCode: 'SB_03_TIMEOUT_UNKNOWN_RECOVERY' };
    if (!await prisma.nidhiScenarioRun.findFirst({ where: { ...scenarioScope, status: 'PASS' } })) {
      const run = await executeScenarioByCode(makerActor, scenarioScope.scenarioCode, { businessDate: today, seed: 'onboarding-capture-recovered' });
      if (run?.status !== 'PASS') throw new Error('NIDHI_CAPTURE_SANDBOX_SCENARIO_FAILED');
    }
    if (!await prisma.nidhiScenarioRun.findFirst({ where: { ...scenarioScope, status: 'PAUSED' } })) {
      const run = await executeScenarioByCode(makerActor, scenarioScope.scenarioCode, {
        businessDate: today, seed: 'onboarding-capture-held', pauseAfterStep: 1,
      });
      if (run?.status !== 'PAUSED') throw new Error('NIDHI_CAPTURE_UNKNOWN_PAYMENT_FIXTURE_FAILED');
    }
    await syncOperationalBlockersFromEvaluation(makerActor, today);
    const existingManifest = await prisma.nidhiReleaseManifest.findFirst({
      where: { tenantId, appType: NIDHI_APP_TYPE, branchId: bootstrap.hoBranch.id, manifestCode: 'CAPTURE-LOCAL-UAT' },
    });
    const manifest = existingManifest ?? await draftReleaseManifest(makerActor, {
      manifestCode: 'CAPTURE-LOCAL-UAT', businessDate: today, enabledProducts: ['FD', 'RD', 'SAVINGS', 'LENDING'],
    });
    if (manifest.status === 'DRAFT') await submitReleaseManifest(makerActor, manifest.id);

    const existingEvidence = await prisma.nidhiUatEvidenceRecord.findFirst({
      where: { tenantId, appType: NIDHI_APP_TYPE, runId: 'CAPTURE-TRAINING-UAT' },
    });
    if (!existingEvidence) {
      await recordUatEvidenceRecord(makerActor, {
        runId: 'CAPTURE-TRAINING-UAT', phase: 'PHASE5', criterionId: 'P5-14-AC15A', journeyCode: 'J02',
        priority: 'P0', buildSha: manifest.buildSha, businessDate: today, fixtureVersion: 'onboarding-capture',
        actorRoles: 'Maker and Checker', method: 'SCREENSHOT_ONLY', requestedStatus: 'BLOCKED',
        expectedAssertion: 'Hosted build and migration validated via a scoped smoke test',
        actualResult: 'Local synthetic training fixture. Hosted smoke remains pending.', artifactPath: 'p5-s04.png',
      });
    }
  }

  const fixtureRepair = await repairNidhiSyntheticFixtures({
    prisma,
    apply: true,
    tenantId,
    approvalRef: 'DEMO-SEED-APPR-WP29',
    backupRef: 'DEMO-SEED-BKUP-WP29',
    actorId: bootstrap.demoChecker.id,
  });

  // Reconcile GL debits === credits invariant
  const [glTotals] = await prisma.$queryRaw<Array<{ dr: Prisma.Decimal | null; cr: Prisma.Decimal | null; lineCount: bigint }>>`
    SELECT COALESCE(SUM(jl.debit), 0) AS dr, COALESCE(SUM(jl.credit), 0) AS cr, COUNT(*) AS lineCount
    FROM journal_lines jl
    INNER JOIN journal_entries je ON je.id = jl.entry_id
    WHERE je.tenant_id = ${tenantId}
  `;
  const dr = new Prisma.Decimal(glTotals?.dr ?? 0);
  const cr = new Prisma.Decimal(glTotals?.cr ?? 0);
  if (!dr.eq(cr) || !dr.gt(0)) {
    throw new Error(`NIDHI_DEMO_LEDGER_UNBALANCED:${dr.toFixed(2)}:${cr.toFixed(2)}`);
  }

  console.log(JSON.stringify({
    seeded: true,
    reset: shouldReset,
    schema: schemaName,
    tenantId,
    branches: [bootstrap.hoBranch.code, bootstrap.southBranch.code],
    ledgerBalanced: dr.eq(cr),
    totalDebit: dr.toFixed(2),
    totalCredit: cr.toFixed(2),
    journalLineCount: Number(glTotals?.lineCount ?? 0),
    repairedSyntheticFixtures: fixtureRepair.repaired,
    productionExecutionDisabled: true,
    ...(capture ? { capture } : {}),
    ...(printInitialPasswords && Object.keys(generatedCreds).length > 0 ? { initialPasswords: generatedCreds } : {}),
  }, null, 2));
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : 'NIDHI_HOSTED_DEMO_SEED_FAILED');
    if (err instanceof Error && process.argv.includes('--onboarding-capture')) {
      for (const frame of err.stack?.split(/\r?\n/).slice(1).filter(line => /[/\\](lib|scripts)[/\\]/.test(line)).slice(0, 5) ?? []) {
        console.error(frame.trim());
      }
    }
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
