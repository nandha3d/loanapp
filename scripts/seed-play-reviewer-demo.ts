/**
 * Provision an isolated synthetic demo organisation (`play-demo`) for Google
 * Play Store app review and staging verification.
 *
 * Usage (Linux / VPS):
 *   PLAY_DEMO_PASSWORD="<strong-password>" npx tsx scripts/seed-play-reviewer-demo.ts
 *
 * Never uses production customer/tenant data. Safe & idempotent on re-runs.
 */
import { hash } from 'bcryptjs';
import prisma from '../lib/db';
import { ALL_MODULES } from '../types/modules';

async function main() {
  const password = (process.env.PLAY_DEMO_PASSWORD ?? '').trim();
  if (password.length < 10) {
    throw new Error('Set PLAY_DEMO_PASSWORD (min 10 chars) before running.');
  }
  const passwordHash = await hash(password, 12);
  const slug = 'play-demo';
  const now = new Date();
  const oneYearLater = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);

  const tenant = await prisma.tenant.upsert({
    where: { slug },
    update: { name: 'ZoloFund Play Demo Org', status: 'active', deletedAt: null },
    create: { name: 'ZoloFund Play Demo Org', slug, status: 'active' },
  });

  const branch = await prisma.branch.upsert({
    where: { tenantId_code: { tenantId: tenant.id, code: 'HQ' } },
    update: {
      name: 'Head Office (Demo)',
      status: 'active',
      enabledModules: JSON.stringify(ALL_MODULES),
    },
    create: {
      tenantId: tenant.id,
      name: 'Head Office (Demo)',
      code: 'HQ',
      status: 'active',
      enabledModules: JSON.stringify(ALL_MODULES),
    },
  });

  await prisma.tenantSubscription.upsert({
    where: { tenantId: tenant.id },
    update: {
      plan: 'enterprise',
      status: 'active',
      currentPeriodEnd: oneYearLater,
      maxActiveLoans: 500,
      maxAgents: 50,
      maxBranches: 10,
      enabledModules: JSON.stringify(ALL_MODULES),
      statutoryRegistersEnabled: true,
    },
    create: {
      tenantId: tenant.id,
      plan: 'enterprise',
      status: 'active',
      currentPeriodEnd: oneYearLater,
      maxActiveLoans: 500,
      maxAgents: 50,
      maxBranches: 10,
      enabledModules: JSON.stringify(ALL_MODULES),
      statutoryRegistersEnabled: true,
    },
  });

  await prisma.appSetting.upsert({
    where: { tenantId_key: { tenantId: tenant.id, key: 'play_staff_enabled' } },
    update: { value: 'true', group: 'security' },
    create: {
      tenantId: tenant.id,
      key: 'play_staff_enabled',
      value: 'true',
      group: 'security',
    },
  });

  const adminUser = await upsertDemoUser({
    tenantId: tenant.id,
    branchId: branch.id,
    username: 'play.reviewer',
    phone: '9000099901',
    email: 'play-reviewer-demo@zolofunds.com',
    name: 'Play Store Reviewer (Admin)',
    role: 'superadmin',
    appType: 'chitfunds',
    passwordHash,
  });

  await prisma.branch.update({
    where: { id: branch.id },
    data: { superadminId: adminUser.id },
  });

  const opsChecker = await upsertDemoUser({
    tenantId: tenant.id,
    branchId: branch.id,
    username: 'play.checker',
    phone: '9000099902',
    email: 'play-checker-demo@zolofunds.com',
    name: 'Play Verification Checker',
    role: 'superadmin',
    appType: 'microlending',
    passwordHash,
  });

  await upsertDemoUser({
    tenantId: tenant.id,
    branchId: branch.id,
    username: 'play.restricted',
    phone: '9000099903',
    email: 'play-agent-demo@zolofunds.com',
    name: 'Play Restricted Staff',
    role: 'agent',
    appType: 'chitfunds',
    passwordHash,
  });

  // Synthetic verification records (separate submitter & checker per maker-checker rule).
  for (const appType of ALL_MODULES) {
    const caps = appType === 'chitfunds' ? ['chit.records.read'] : ['portfolio.read'];
    await prisma.playStaffVerification.upsert({
      where: { tenantId_appType: { tenantId: tenant.id, appType } },
      update: {
        status: 'verified',
        jurisdiction: 'India (Tamil Nadu)',
        legalEntityRef: 'UDYAM-TN-07-0135439',
        classification: 'B2B_STAFF_OPERATIONS_READ_ONLY',
        evidenceRef: 'psv_000000000000000000000001',
        decisionRef: 'PLAY-DEMO-VERIFIED-2026',
        capabilities: caps,
        submittedBy: adminUser.id,
        reviewedBy: opsChecker.id,
        reviewedAt: now,
        validUntil: oneYearLater,
      },
      create: {
        tenantId: tenant.id,
        appType,
        status: 'verified',
        jurisdiction: 'India (Tamil Nadu)',
        legalEntityRef: 'UDYAM-TN-07-0135439',
        classification: 'B2B_STAFF_OPERATIONS_READ_ONLY',
        evidenceRef: 'psv_000000000000000000000001',
        decisionRef: 'PLAY-DEMO-VERIFIED-2026',
        capabilities: caps,
        submittedBy: adminUser.id,
        reviewedBy: opsChecker.id,
        reviewedAt: now,
        validUntil: oneYearLater,
      },
    });
  }

  // Sample synthetic customer + registered chit + loan so review screens show realistic data.
  const demoCustomer = await prisma.customer.upsert({
    where: { tenantId_customerCode: { tenantId: tenant.id, customerCode: 'DEMO-CUST-001' } },
    update: { name: 'Demo Subscriber One', appType: 'chitfunds', branchId: branch.id, status: 'active' },
    create: {
      tenantId: tenant.id,
      branchId: branch.id,
      customerCode: 'DEMO-CUST-001',
      name: 'Demo Subscriber One',
      phone: '9000088801',
      address: 'Synthetic Demo Address, Erode',
      appType: 'chitfunds',
      status: 'active',
      kycStatus: 'verified',
    },
  });

  const existingChit = await prisma.chitGroup.findFirst({
    where: { tenantId: tenant.id, name: 'Demo Registered Chit 1L', deletedAt: null },
    select: { id: true },
  });
  if (!existingChit) {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const group = await prisma.chitGroup.create({
      data: {
        tenantId: tenant.id,
        branchId: branch.id,
        appType: 'chitfunds',
        groupCode: 'CF-DEMO-01',
        name: 'Demo Registered Chit 1L',
        chitValue: 100000,
        monthlyContrib: 10000,
        totalMembers: 10,
        durationMonths: 10,
        commissionPct: 5,
        startDate: start,
        status: 'active',
        complianceStatus: 'active',
        chitType: 'registered',
        auctionType: 'open_manual',
        registrationNo: 'REG-DEMO-PLAY-001',
        registrarOffice: 'Erode Chit Registrar (Demo)',
        foremanName: adminUser.name,
      },
    });
    const member = await prisma.chitMember.create({
      data: {
        chitGroupId: group.id,
        customerId: demoCustomer.id,
        memberNumber: 1,
        ticketNo: '1',
        agreementStatus: 'verified',
      },
    });
    await prisma.chitAuction.create({
      data: {
        chitGroupId: group.id,
        periodNumber: 1,
        auctionDate: oneYearLater,
        status: 'pending',
        roomStatus: 'scheduled',
      },
    });
    await prisma.chitSubscription.create({
      data: {
        memberId: member.id,
        periodNumber: 1,
        dueDate: start,
        dueAmount: 10000,
        baseDueAmount: 10000,
        paidAmount: 10000,
        status: 'paid',
        paidAt: now,
      },
    });
  }

  const demoLoanCustomer = await prisma.customer.upsert({
    where: { tenantId_customerCode: { tenantId: tenant.id, customerCode: 'DEMO-ML-CUST-001' } },
    update: { name: 'Demo Micro Borrower', appType: 'microlending', branchId: branch.id, status: 'active' },
    create: {
      tenantId: tenant.id,
      branchId: branch.id,
      customerCode: 'DEMO-ML-CUST-001',
      name: 'Demo Micro Borrower',
      phone: '9000088802',
      address: 'Synthetic Demo Address 2, Erode',
      appType: 'microlending',
      status: 'active',
      kycStatus: 'verified',
    },
  });

  const existingLoan = await prisma.loan.findFirst({
    where: { tenantId: tenant.id, loanCode: 'LN-DEMO-001', deletedAt: null },
    select: { id: true },
  });
  if (existingLoan) {
    await prisma.loan.update({
      where: { id: existingLoan.id },
      data: { customerId: demoLoanCustomer.id, branchId: branch.id, appType: 'microlending' },
    });
  } else {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const loan = await prisma.loan.create({
      data: {
        tenantId: tenant.id,
        branchId: branch.id,
        loanCode: 'LN-DEMO-001',
        customerId: demoLoanCustomer.id,
        loanType: 'emi_flat',
        appType: 'microlending',
        principal: 10000,
        deduction: 0,
        disbursed: 10000,
        frequency: 'monthly',
        tenure: 10,
        startDate: start,
        perInstalment: 1100,
        penaltyRate: 0,
        totalPayable: 11000,
        status: 'active',
        totalInstalments: 10,
        createdById: adminUser.id,
      },
    });
    await prisma.instalment.create({
      data: {
        loanId: loan.id,
        instalmentNo: 1,
        dueDate: oneYearLater,
        dueAmount: 1100,
        receivedAmount: 0,
        status: 'upcoming',
      },
    });
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        organisation: slug,
        branch: branch.name,
        reviewerAdminUsername: adminUser.username,
        reviewerRestrictedUsername: 'play.restricted',
        verifiedModules: ALL_MODULES,
      },
      null,
      2,
    ),
  );
}

async function upsertDemoUser(input: {
  tenantId: string;
  branchId: string;
  username: string;
  phone: string;
  email: string;
  name: string;
  role: string;
  appType: string;
  passwordHash: string;
}) {
  const existing = await prisma.user.findFirst({
    where: { tenantId: input.tenantId, username: input.username, deletedAt: null },
    select: { id: true },
  });
  if (existing) {
    return prisma.user.update({
      where: { id: existing.id },
      data: {
        branchId: input.branchId,
        name: input.name,
        role: input.role,
        appType: input.appType,
        status: 'active',
        passwordHash: input.passwordHash,
        totpSecret: null,
      },
    });
  }
  return prisma.user.create({
    data: {
      tenantId: input.tenantId,
      branchId: input.branchId,
      username: input.username,
      phone: input.phone,
      email: input.email,
      name: input.name,
      role: input.role,
      appType: input.appType,
      status: 'active',
      passwordHash: input.passwordHash,
      totpSecret: null,
    },
  });
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
