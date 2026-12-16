import { execFileSync } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, rmSync, rmdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { hash } from 'bcryptjs';
import { encryptField } from '../lib/pii';
import { prepareEncryptedEvidence, storeEncryptedEvidenceInTx } from '../lib/nidhi/evidenceStorage';
import { getNidhiEdition, NIDHI_APP_TYPE, NIDHI_CUSTOMER_WORKSPACE_FLAG } from '../lib/nidhi/edition';
import { NIDHI_ONBOARDING_FLAG, NIDHI_ONBOARDING_POLICY_PREFIX } from '../lib/nidhi/membership/onboardingContract';
import { buildVerifiedSourceRegister } from '../lib/nidhi/regulatorySourceCatalogue';
import { computeSyntheticFixtureDigest } from '../lib/nidhi/syntheticFixtureRepair';
import {
  buildSandboxLedgerMatrixSummary,
  ensureNidhiSandboxCoaAndPeriodInTx,
} from '../lib/nidhi/activation';
import type { NidhiAuthorityGrant } from '../lib/nidhi/authority';

const PRE_NIDHI_BASELINE_COMMIT = '0c1a856961597d55fd136bc0b8cdef707f36ddd5';
const FIRST_NIDHI_MIGRATION = '20261203170000_nidhi_policy_governance';
const SCHEMA_PATH = 'prisma/schema.prisma';
const require = createRequire(import.meta.url);

function loadEnvLocalIfPresent() {
  for (const candidate of ['.env', '.env.local']) {
    if (!existsSync(candidate)) continue;
    const raw = require('node:fs').readFileSync(candidate, 'utf8') as string;
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      if (process.env[key] !== undefined) continue;
      let val = trimmed.slice(eqIdx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      process.env[key] = val;
    }
  }
}

async function applyOrVerifyMigrations(prismaCli: string) {
  const { default: prisma } = await import('../lib/db');
  let tableCount = BigInt(0);
  try {
    const [row] = await prisma.$queryRaw<{ count: bigint }[]>`
      SELECT COUNT(*) AS count FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()`;
    tableCount = row?.count ?? BigInt(0);
  } finally {
    await prisma.$disconnect();
  }

  const runPrisma = (...args: string[]) =>
    execFileSync(process.execPath, [prismaCli, ...args], { stdio: 'inherit', env: process.env });

  if (tableCount === BigInt(0)) {
    const migrations = readdirSync('prisma/migrations', { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && /^\d{14}_nidhi_[a-z0-9_]+$/.test(entry.name) && entry.name >= FIRST_NIDHI_MIGRATION)
      .map((entry) => entry.name)
      .sort();
    if (migrations[0] !== FIRST_NIDHI_MIGRATION) {
      throw new Error('NIDHI_GOVERNANCE_MIGRATION_MISSING');
    }
    const priorSchema = execFileSync('git', ['show', `${PRE_NIDHI_BASELINE_COMMIT}:${SCHEMA_PATH}`], { encoding: 'utf8' });
    const folder = mkdtempSync(join(tmpdir(), 'nidhi-provision-'));
    const baselineSchema = join(folder, 'schema.prisma');
    const baselineSql = join(folder, 'baseline.sql');
    try {
      writeFileSync(baselineSchema, priorSchema, 'utf8');
      const ddl = execFileSync(
        process.execPath,
        [prismaCli, 'migrate', 'diff', '--from-empty', '--to-schema-datamodel', baselineSchema, '--script'],
        { encoding: 'utf8', env: process.env },
      );
      writeFileSync(baselineSql, ddl, 'utf8');
      runPrisma('db', 'execute', '--schema', SCHEMA_PATH, '--file', baselineSql);
      for (const migration of migrations) {
        console.log(`Applying migration ${migration}`);
        runPrisma('db', 'execute', '--schema', SCHEMA_PATH, '--file', `prisma/migrations/${migration}/migration.sql`);
      }
    } finally {
      rmSync(baselineSql, { force: true });
      rmSync(baselineSchema, { force: true });
      rmdirSync(folder);
    }
  } else {
    console.log(`Existing schema detected (${tableCount.toString()} tables); skipping fresh SQL seed DDL.`);
  }

  runPrisma('migrate', 'diff', '--from-schema-datasource', SCHEMA_PATH, '--to-schema-datamodel', SCHEMA_PATH, '--exit-code');
  runPrisma('validate', '--schema', SCHEMA_PATH);
}

async function seedSandboxData(tenantId: string, customerWorkspace: boolean) {
  const { default: prisma } = await import('../lib/db');
  const superadminPassOverride = process.env.NIDHI_SANDBOX_SUPERADMIN_PASSWORD?.trim();
  const checkerPassOverride = process.env.NIDHI_SANDBOX_CHECKER_PASSWORD?.trim();
  const makerPassOverride = process.env.NIDHI_SANDBOX_MAKER_PASSWORD?.trim();
  const tellerPassOverride = process.env.NIDHI_SANDBOX_TELLER_PASSWORD?.trim();
  let generatedSuperadminPass: string | null = null;
  let generatedCheckerPass: string | null = null;
  let generatedMakerPass: string | null = null;
  let generatedTellerPass: string | null = null;

  try {
    return await prisma.$transaction(async (tx) => {
      const otherActiveTenants = await tx.tenant.count({
        where: { id: { not: tenantId }, status: 'active', deletedAt: null },
      });
      if (otherActiveTenants > 0) {
        throw new Error('NIDHI_SINGLE_ACTIVE_TENANT_VIOLATION');
      }

      await tx.tenant.upsert({
        where: { id: tenantId },
        update: { status: 'active', deletedAt: null },
        create: { id: tenantId, slug: tenantId, name: 'NidhiCore Sandbox', status: 'active' },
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

      if (customerWorkspace) {
        const key = NIDHI_CUSTOMER_WORKSPACE_FLAG;
        await tx.appSetting.upsert({
          where: { tenantId_key: { tenantId, key } },
          create: { tenantId, key, value: '1', group: 'features' },
          update: { value: '1' },
        });
      }

      let superadmin = await tx.user.findUnique({
        where: { tenantId_username: { tenantId, username: 'nidhi_superadmin' } },
      });
      if (!superadmin) {
        const plain = superadminPassOverride || `Sup#${randomBytes(6).toString('hex')}`;
        if (!superadminPassOverride) generatedSuperadminPass = plain;
        superadmin = await tx.user.create({
          data: {
            tenantId,
            appType: NIDHI_APP_TYPE,
            role: 'superadmin',
            isPrimaryAdmin: true,
            name: 'Nidhi Sandbox Superadmin',
            username: 'nidhi_superadmin',
            phone: '9000000900',
            email: 'nidhi-superadmin@sandbox.local',
            passwordHash: await hash(plain, 12),
            status: 'active',
          },
        });
      }

      const branch = await tx.branch.upsert({
        where: { tenantId_code: { tenantId, code: 'HO' } },
        update: {
          status: 'active',
          deletedAt: null,
          enabledModules: JSON.stringify([NIDHI_APP_TYPE]),
          superadminId: superadmin.id,
        },
        create: {
          tenantId,
          name: 'Head Office (Sandbox)',
          code: 'HO',
          status: 'active',
          enabledModules: JSON.stringify([NIDHI_APP_TYPE]),
          superadminId: superadmin.id,
        },
      });

      if (superadmin.branchId !== branch.id) {
        superadmin = await tx.user.update({
          where: { id: superadmin.id },
          data: { branchId: branch.id },
        });
      }

      let checker = await tx.user.findUnique({
        where: { tenantId_username: { tenantId, username: 'nidhi_checker' } },
      });
      if (!checker) {
        const plain = checkerPassOverride || `Chk#${randomBytes(6).toString('hex')}`;
        if (!checkerPassOverride) generatedCheckerPass = plain;
        checker = await tx.user.create({
          data: {
            tenantId,
            appType: NIDHI_APP_TYPE,
            branchId: branch.id,
            role: 'superadmin',
            name: 'Nidhi Sandbox Checker',
            username: 'nidhi_checker',
            phone: '9000000902',
            email: 'nidhi-checker@sandbox.local',
            passwordHash: await hash(plain, 12),
            status: 'active',
          },
        });
      } else if (checker.branchId !== branch.id) {
        checker = await tx.user.update({ where: { id: checker.id }, data: { branchId: branch.id } });
      }

      let maker = await tx.user.findUnique({
        where: { tenantId_username: { tenantId, username: 'nidhi_maker' } },
      });
      if (!maker) {
        const plain = makerPassOverride || `Mkr#${randomBytes(6).toString('hex')}`;
        if (!makerPassOverride) generatedMakerPass = plain;
        maker = await tx.user.create({
          data: {
            tenantId,
            appType: NIDHI_APP_TYPE,
            branchId: branch.id,
            role: 'admin',
            name: 'Nidhi Sandbox Maker',
            username: 'nidhi_maker',
            phone: '9000000901',
            email: 'nidhi-maker@sandbox.local',
            passwordHash: await hash(plain, 12),
            status: 'active',
          },
        });
      } else if (maker.branchId !== branch.id) {
        maker = await tx.user.update({ where: { id: maker.id }, data: { branchId: branch.id } });
      }

      let teller = await tx.user.findUnique({
        where: { tenantId_username: { tenantId, username: 'nidhi_teller' } },
      });
      if (!teller) {
        const plain = tellerPassOverride || `Tlr#${randomBytes(6).toString('hex')}`;
        if (!tellerPassOverride) generatedTellerPass = plain;
        teller = await tx.user.create({
          data: {
            tenantId,
            appType: NIDHI_APP_TYPE,
            branchId: branch.id,
            role: 'agent',
            name: 'Nidhi Sandbox Teller',
            username: 'nidhi_teller',
            phone: '9000000903',
            email: 'nidhi-teller@sandbox.local',
            passwordHash: await hash(plain, 12),
            status: 'active',
          },
        });
      } else if (teller.branchId !== branch.id) {
        teller = await tx.user.update({ where: { id: teller.id }, data: { branchId: branch.id } });
      }

      for (const staffUser of [superadmin, checker, maker, teller]) {
        await tx.userBranchModule.upsert({
          where: { userId_branchId: { userId: staffUser.id, branchId: branch.id } },
          update: { enabledModules: JSON.stringify([NIDHI_APP_TYPE]) },
          create: {
            userId: staffUser.id,
            branchId: branch.id,
            enabledModules: JSON.stringify([NIDHI_APP_TYPE]),
          },
        });
      }

      const grantsRow = await tx.appSetting.findUnique({
        where: { tenantId_key: { tenantId, key: 'nidhi_authority_grants' } },
        select: { value: true },
      });
      let grants: NidhiAuthorityGrant[] = [];
      if (grantsRow?.value) {
        try {
          const parsed = JSON.parse(grantsRow.value);
          if (Array.isArray(parsed)) grants = parsed as NidhiAuthorityGrant[];
        } catch {
          grants = [];
        }
      }
      const ensureGrant = (userId: string, role: 'maker' | 'checker' | 'teller', reason: string) => {
        const hasActive = grants.some(
          (g) => g.userId === userId && g.role === role && !g.revokedAt && (!g.expiresAt || new Date(g.expiresAt) > new Date()),
        );
        if (!hasActive) {
          grants.push({
            id: `auth-${randomUUID()}`,
            userId,
            role,
            branchId: branch.id,
            grantedById: superadmin!.id,
            grantedAt: new Date().toISOString(),
            expiresAt: null,
            revokedAt: null,
            revokedById: null,
            reason,
            isDelegation: false,
          });
        }
      };
      ensureGrant(checker.id, 'checker', 'Sandbox initial checker appointment');
      ensureGrant(maker.id, 'maker', 'Sandbox initial maker appointment');
      ensureGrant(teller.id, 'teller', 'Sandbox initial teller appointment');
      await tx.appSetting.upsert({
        where: { tenantId_key: { tenantId, key: 'nidhi_authority_grants' } },
        update: { value: JSON.stringify(grants), group: 'nidhi_authority' },
        create: {
          tenantId,
          key: 'nidhi_authority_grants',
          value: JSON.stringify(grants),
          group: 'nidhi_authority',
        },
      });

      const accounting = await ensureNidhiSandboxCoaAndPeriodInTx(tx, tenantId, NIDHI_APP_TYPE);

      const now = new Date();
      let policyVersion = await tx.nidhiPolicyVersion.findFirst({
        where: { tenantId, appType: NIDHI_APP_TYPE, appliesFrom: { lte: now }, appliesUntil: { gt: now }, approval: { isNot: null } },
        orderBy: { appliesFrom: 'desc' },
      });
      if (!policyVersion) {
        const versionCode = 'NIDHI-SANDBOX-V1';
        policyVersion = await tx.nidhiPolicyVersion.findFirst({
          where: { tenantId, appType: NIDHI_APP_TYPE, versionCode },
        });
        if (!policyVersion) {
          policyVersion = await tx.nidhiPolicyVersion.create({
            data: {
              tenantId,
              appType: NIDHI_APP_TYPE,
              versionCode,
              legalEntityRef: 'nidhicore-sandbox-entity',
              legalRegime: 'NIDHI_RULES_2014',
              sourceRegister: buildVerifiedSourceRegister('Nidhi Rules 2014'),
              evidenceHash: computeSyntheticFixtureDigest('SANDBOX-POL-V1', { versionCode }),
              appliesFrom: new Date(Date.now() - 86_400_000),
              appliesUntil: new Date(Date.now() + 365 * 86_400_000),
              makerId: maker.id,
              makerBranchId: branch.id,
              approval: {
                create: {
                  checkerId: checker.id,
                  checkerBranchId: branch.id,
                  signedEvidenceHash: computeSyntheticFixtureDigest('SANDBOX-POL-V1-APPROVAL', { versionCode }),
                  approvedAt: new Date(Date.now() - 3_600_000),
                },
              },
            },
          });
        }
      }

      let shareTermsRow = await tx.nidhiShareTerms.findFirst({
        where: { tenantId, appType: NIDHI_APP_TYPE, branchId: branch.id, policyVersionId: policyVersion.id },
      });
      if (!shareTermsRow) {
        shareTermsRow = await tx.nidhiShareTerms.create({
          data: {
            tenantId,
            appType: NIDHI_APP_TYPE,
            branchId: branch.id,
            policyVersionId: policyVersion.id,
            nominalValue: '10.00',
            minimumAdmissionShares: 0,
            minimumFdShares: 10,
            minimumRdShares: 10,
            minimumSavingsShares: 1,
            minimumAge: 18,
            sharePaymentCondition: 'NONE_AT_ADMISSION',
            isSyntheticTraining: true,
            evidenceHash: computeSyntheticFixtureDigest('SANDBOX-SHARE-TERMS', { versionCode: policyVersion.versionCode }),
            makerId: maker.id,
            checkerId: checker.id,
            approvedAt: new Date(Date.now() - 3_600_000),
          },
        });
      }
      const onboardingPol = {
        requireAddress: false,
        requireEmail: false,
        requireIntroducer: false,
        allowNominationDeferral: true,
        nomineeAdultAge: 18,
        memberNumberPrefix: 'DEMO-MEM',
        documents: [{ key: 'identity', types: ['PAN', 'PASSPORT', 'AADHAAR_LAST4'], required: true }],
      };
      const onboardingPolicyDigest = createHash('sha256').update(JSON.stringify(onboardingPol)).digest('hex');
      await tx.appSetting.upsert({
        where: { tenantId_key: { tenantId, key: NIDHI_ONBOARDING_FLAG } },
        update: { value: '1', group: 'features' },
        create: { tenantId, key: NIDHI_ONBOARDING_FLAG, value: '1', group: 'features' },
      });
      await tx.appSetting.upsert({
        where: { tenantId_key: { tenantId, key: NIDHI_ONBOARDING_POLICY_PREFIX + policyVersion.id } },
        update: { value: JSON.stringify(onboardingPol), group: 'nidhi_synthetic_test' },
        create: {
          tenantId,
          key: NIDHI_ONBOARDING_POLICY_PREFIX + policyVersion.id,
          value: JSON.stringify(onboardingPol),
          group: 'nidhi_synthetic_test',
        },
      });

      const defaultTerms = [
        { collateralClass: 'GOLD', maxLtvPct: '75.00', maxTenureMonths: 12, maxRateSpreadPct: '2.00', memberExposureCap: '500000.00', maxValuationAgeDays: 30, requireFirstNamedJointHolder: true },
        { collateralClass: 'PROPERTY', maxLtvPct: '50.00', maxTenureMonths: 60, maxRateSpreadPct: '2.00', memberExposureCap: '1000000.00', maxValuationAgeDays: 90, requireFirstNamedJointHolder: true },
        { collateralClass: 'FD_LIEN', maxLtvPct: '75.00', maxTenureMonths: 36, maxRateSpreadPct: '2.00', memberExposureCap: '1000000.00', maxValuationAgeDays: 90, requireFirstNamedJointHolder: true },
      ] as const;

      for (const spec of defaultTerms) {
        const existingTerms = await tx.nidhiLendingPolicyTerms.findUnique({
          where: {
            tenantId_appType_policyVersionId_collateralClass: {
              tenantId,
              appType: NIDHI_APP_TYPE,
              policyVersionId: policyVersion.id,
              collateralClass: spec.collateralClass,
            },
          },
        });
        if (!existingTerms) {
          await tx.nidhiLendingPolicyTerms.create({
            data: {
              tenantId,
              appType: NIDHI_APP_TYPE,
              policyVersionId: policyVersion.id,
              ...spec,
              evidenceHash: computeSyntheticFixtureDigest('SANDBOX-LENDING-TERMS', { collateralClass: spec.collateralClass }),
              makerId: maker.id,
              checkerId: checker.id,
              approvedAt: new Date(Date.now() - 3_600_000),
            },
          });
        }
      }

      const demoVerifiedAt = new Date(Date.now() - 3_600_000);
      const demoCustomer = await tx.customer.upsert({
        where: { tenantId_customerCode: { tenantId, customerCode: 'DEMO-CUST-001' } },
        update: { status: 'active', deletedAt: null, kycStatus: 'verified', kycMethod: 'manual_onboarding_review', kycVerifiedAt: demoVerifiedAt, kycVerifiedById: checker.id },
        create: {
          tenantId,
          appType: NIDHI_APP_TYPE,
          branchId: branch.id,
          customerCode: 'DEMO-CUST-001',
          name: 'Demo Nidhi Member',
          phone: '9000000999',
          kycStatus: 'verified',
          kycMethod: 'manual_onboarding_review',
          kycVerifiedAt: demoVerifiedAt,
          kycVerifiedById: checker.id,
          status: 'active',
        },
      });
      const demoMember = await tx.nidhiMemberProfile.upsert({
        where: { customerId: demoCustomer.id },
        update: { membershipStatus: 'approved' },
        create: {
          tenantId,
          appType: NIDHI_APP_TYPE,
          branchId: branch.id,
          customerId: demoCustomer.id,
          memberNumber: 'DEMO-MEM-001',
          membershipStatus: 'approved',
          dateOfBirth: new Date('1990-01-15T00:00:00.000Z'),
          evidenceHash: computeSyntheticFixtureDigest('SANDBOX-MEMBER-KYC', { memberNumber: 'DEMO-MEM-001' }),
          makerId: maker.id,
          checkerId: checker.id,
          joinedAt: new Date(Date.now() - 3_600_000),
        },
      });
      const existingDemoCase = await tx.nidhiOnboardingCase.findFirst({
        where: { tenantId, appType: NIDHI_APP_TYPE, branchId: branch.id, customerId: demoCustomer.id },
      });
      if (!existingDemoCase) {
        const prepared = await prepareEncryptedEvidence(
          Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'),
          'image/png',
        );
        const demoCase = await tx.nidhiOnboardingCase.create({
          data: {
            tenantId,
            appType: NIDHI_APP_TYPE,
            branchId: branch.id,
            caseRef: 'APP-DEMO-CUST-001',
            kind: 'ADMISSION',
            stage: 'ADMITTED',
            activeCustomerId: null,
            customerId: demoCustomer.id,
            memberId: demoMember.id,
            makerId: maker.id,
            personName: demoCustomer.name,
            revisionNo: 1,
            version: 3,
          },
        });
        const storedEv = await storeEncryptedEvidenceInTx(
          tx,
          { tenantId, appType: NIDHI_APP_TYPE, branchId: branch.id, category: 'KYC', subjectRef: demoCase.id, revision: 'onboarding-demo-cust-001' },
          maker.id,
          prepared,
        );
        const demoRev = await tx.nidhiOnboardingRevision.create({
          data: {
            caseId: demoCase.id,
            number: 1,
            policyId: policyVersion.id,
            policyDigest: onboardingPolicyDigest,
            termsId: shareTermsRow.id,
            snapshotDigest: computeSyntheticFixtureDigest('SANDBOX_DEMO_ONBOARDING', { customerId: demoCustomer.id }),
            data: {
              personal: { name: demoCustomer.name, birthDate: '1990-01-15', applicantType: 'individual' },
              contact: { phone: demoCustomer.phone, email: '', address: '', city: '', region: '', postalCode: '', correspondence: '' },
              membership: { acknowledgedTermsId: shareTermsRow.id, nominationDeclinedReason: 'Provisioned demo baseline member.' },
            },
          },
        });
        await tx.nidhiOnboardingDocument.create({
          data: {
            revisionId: demoRev.id,
            requirement: 'identity',
            documentType: 'PAN',
            reference: encryptField('DEMOP0999A'),
            expiresOn: null,
            evidenceId: storedEv.id,
            evidenceDigest: storedEv.checksumSha256,
            evidenceVersion: 'onboarding-demo-cust-001',
            fileName: 'TRAINING ONLY - demo-cust-001-pan.png',
            scanner: prepared.scanner,
            scannedAt: demoVerifiedAt,
          },
        });
        await tx.nidhiOnboardingRevision.update({
          where: { id: demoRev.id },
          data: { submittedAt: new Date(Date.now() - 7_200_000), submittedBy: maker.id },
        });
        await tx.nidhiOnboardingEvent.create({
          data: {
            caseId: demoCase.id,
            revisionId: demoRev.id,
            action: 'KYC_VERIFIED',
            actorId: checker.id,
            actorRole: checker.role,
            createdAt: demoVerifiedAt,
            detail: { outcome: 'verify', remarks: 'Synthetic training KYC evidence independently reviewed.' },
          },
        });
      }

      const bankCoa = await tx.account.findUnique({
        where: { tenantId_code: { tenantId, code: '1201' } },
        select: { id: true },
      });
      if (bankCoa) {
        const bankAccount = await tx.bankAccount.upsert({
          where: { tenantId_appType_accountNo: { tenantId, appType: NIDHI_APP_TYPE, accountNo: '999900001201' } },
          update: { isActive: true, ledgerAccountId: bankCoa.id },
          create: {
            tenantId,
            appType: NIDHI_APP_TYPE,
            branchId: branch.id,
            name: 'Nidhi Sandbox Settlement Bank',
            bankName: 'Synthetic Bank',
            accountNo: '999900001201',
            ifsc: 'SYNT0001201',
            ledgerAccountId: bankCoa.id,
            openingBalance: '1000000.00',
            openingAsOf: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)),
            isActive: true,
          },
        });
        const existingDemoStmt = await tx.bankStatement.findFirst({
          where: { bankAccountId: bankAccount.id, fileName: 'sandbox-demo-statement.csv' },
          select: { id: true },
        });
        if (!existingDemoStmt) {
          await tx.bankStatement.create({
            data: {
              bankAccountId: bankAccount.id,
              fileName: 'sandbox-demo-statement.csv',
              fileFormat: 'csv',
              statementFrom: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)),
              statementTo: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)),
              openingBalance: '1000000.00',
              closingBalance: '1000000.00',
              importedById: checker.id,
            },
          });
        }
      }

      const matrixSummary = buildSandboxLedgerMatrixSummary();
      return {
        tenantId,
        branchId: branch.id,
        branchCode: branch.code,
        superadminId: superadmin.id,
        superadminUsername: superadmin.username,
        generatedSuperadminPass,
        checkerId: checker.id,
        checkerUsername: checker.username,
        generatedCheckerPass,
        makerId: maker.id,
        makerUsername: maker.username,
        generatedMakerPass,
        tellerId: teller.id,
        tellerUsername: teller.username,
        generatedTellerPass,
        policyVersionId: policyVersion.id,
        accounting,
        ledgerMatrixSha256: matrixSummary.sha256,
        productionExecutionDisabled: true as const,
      };
    });
  } finally {
    await prisma.$disconnect();
  }
}

async function main() {
  loadEnvLocalIfPresent();
  if (process.env.NODE_ENV === 'production') {
    throw new Error('NIDHI_SANDBOX_PROVISION_PROHIBITED_IN_PRODUCTION');
  }
  const edition = getNidhiEdition();
  if (!edition) {
    throw new Error('NIDHI_CORE_EDITION_ENV_REQUIRED');
  }
  const prismaCli = require.resolve('prisma');
  if (process.env.NIDHI_SKIP_PRISMA_GENERATE !== '1') {
    execFileSync(process.execPath, [prismaCli, 'generate', '--schema', SCHEMA_PATH], { stdio: 'inherit', env: process.env });
  }
  await applyOrVerifyMigrations(prismaCli);
  const customerWorkspace = process.argv.includes('--customer-workspace');
  const summary = await seedSandboxData(edition.tenantId, customerWorkspace);

  console.log('\n=== NidhiCore Sandbox Provisioning Complete ===');
  console.log(JSON.stringify({
    tenantId: summary.tenantId,
    branchId: summary.branchId,
    branchCode: summary.branchCode,
    enabledModule: NIDHI_APP_TYPE,
    policyVersionId: summary.policyVersionId,
    accounting: summary.accounting,
    productionExecutionDisabled: summary.productionExecutionDisabled,
    superadmin: { id: summary.superadminId, username: summary.superadminUsername, initialPasswordPrinted: Boolean(summary.generatedSuperadminPass) },
    checker: { id: summary.checkerId, username: summary.checkerUsername, initialPasswordPrinted: Boolean(summary.generatedCheckerPass) },
    maker: { id: summary.makerId, username: summary.makerUsername, initialPasswordPrinted: Boolean(summary.generatedMakerPass) },
    teller: { id: summary.tellerId, username: summary.tellerUsername, initialPasswordPrinted: Boolean(summary.generatedTellerPass) },
  }, null, 2));
  if (summary.generatedSuperadminPass || summary.generatedCheckerPass || summary.generatedMakerPass || summary.generatedTellerPass) {
    console.log('\nInitial generated credentials (stored hashed; printed once):');
    if (summary.generatedSuperadminPass) console.log(`  nidhi_superadmin: ${summary.generatedSuperadminPass}`);
    if (summary.generatedCheckerPass) console.log(`  nidhi_checker:    ${summary.generatedCheckerPass}`);
    if (summary.generatedMakerPass) console.log(`  nidhi_maker:      ${summary.generatedMakerPass}`);
    if (summary.generatedTellerPass) console.log(`  nidhi_teller:     ${summary.generatedTellerPass}`);
  }
  console.log('\nRecommended sandbox environment variables:');
  console.log(`  DEPLOYMENT_EDITION=NIDHI_CORE`);
  console.log(`  NIDHI_ENVIRONMENT=sandbox`);
  if (customerWorkspace) console.log('  NIDHI_CUSTOMER_WORKSPACE=local_demo');
  console.log(`  NIDHI_TENANT_ID=${edition.tenantId}`);
  console.log(`  NIDHI_ORIGIN=${edition.origin}`);
  console.log(`  NIDHI_POLICY_MAKER_ID=${summary.makerId}`);
  console.log(`  NIDHI_POLICY_CHECKER_ID=${summary.checkerId}`);
  console.log(`  NIDHI_SANDBOX_LEDGER_MATRIX_SHA256=${summary.ledgerMatrixSha256}`);
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : 'NIDHI_SANDBOX_PROVISION_FAILED');
  process.exitCode = 1;
});
