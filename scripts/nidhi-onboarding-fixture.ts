import prisma from '../lib/db';
import { prepareEncryptedEvidence, storeEncryptedEvidenceInTx } from '../lib/nidhi/evidenceStorage';
import { saveLegalIdentityDraft, submitLegalIdentityRevision } from '../lib/nidhi/phase1Setup';
import { proposeBranchLimitRevision } from '../lib/nidhi/phase2Setup';
import { dispatchPhase3Action } from '../lib/nidhi/phase3Setup';
import { saveDepositPolicyRevisionDraft, submitDepositPolicyRevision } from '../lib/nidhi/deposits/policyRevisions';
import { stageDepositChartImport } from '../lib/nidhi/deposits/chartImport';
import type { NidhiPolicyActor } from '../lib/nidhi/policyStore';

export async function seedOnboardingCapturePolicies(maker: NidhiPolicyActor, checker: NidhiPolicyActor, day: string, policyVersionId: string) {
  const { tenantId, appType, branchId } = maker;
  const existingLegal = await prisma.nidhiCompanyLegalRevision.findFirst({
    where: { tenantId, appType, registrationNumber: 'U65990TN2017PLC100102' },
  });
  if (!existingLegal) {
    const purposes = ['INCORPORATION_CERTIFICATE', 'MOA_AOA', 'REGISTERED_OFFICE', 'BOARD_AUTHORITY'] as const;
    const evidenceLinks = await Promise.all(purposes.map(async purpose => {
      const evidence = await prepareEncryptedEvidence(Buffer.from(`%PDF-1.4\n% Synthetic onboarding training evidence ${purpose}\n%%EOF\n`), 'application/pdf');
      const artifact = await prisma.$transaction(tx => storeEncryptedEvidenceInTx(tx, {
        tenantId, appType, branchId, category: 'DOCUMENT', subjectRef: 'capture-legal-identity', revision: purpose,
      }, maker.userId, evidence));
      return { purpose, label: `Synthetic ${purpose.replaceAll('_', ' ').toLowerCase()}`, artifactId: artifact.id };
    }));
    const draft = await saveLegalIdentityDraft(maker, {
      legalName: 'Navodaya Synthetic Nidhi Limited', registrationType: 'CIN', registrationNumber: 'U65990TN2017PLC100102',
      incorporationDate: '2017-06-15', registeredAddress: '12 Synthetic Training Road', registeredState: 'Tamil Nadu',
      registeredDistrict: 'Chennai', registeredPin: '600032', fiscalYearStartMonth: 4, timezone: 'Asia/Kolkata',
      supportEmail: 'operations@synthetic.test', supportPhone: '+91-9000000810',
      directors: [{ fullName: 'Synthetic Training Director', role: 'MANAGING_DIRECTOR', dinOrRef: 'DIN00112233', appointedOn: '2017-06-15' }],
      evidenceLinks, effectiveFrom: day,
    });
    await submitLegalIdentityRevision(maker, draft.id, day);
  }

  const end = new Date(`${day}T00:00:00.000Z`);
  end.setUTCFullYear(end.getUTCFullYear() + 1);
  const until = end.toISOString().slice(0, 10);
  if (!await prisma.nidhiDepositChartImport.findFirst({ where: { tenantId, appType, branchId, fileName: 'synthetic-rd-chart.xlsx' } })) {
    await stageDepositChartImport(maker, {
      kind: 'RD', fileName: 'synthetic-rd-chart.xlsx', sheetName: 'RD candidate', openedOn: day, sourceMode: 'WORKBOOK_CANDIDATE',
    });
  }
  if (!await prisma.nidhiBranchLimitRevision.findFirst({ where: { tenantId, appType, branchId, operationKind: 'openDeposit' } })) {
    await proposeBranchLimitRevision(maker, {
      branchId, operationKind: 'openDeposit', channel: 'BANK', perTxnCap: '100000.00', dailyCumulativeCap: '500000.00',
      effectiveFrom: day, reason: 'Synthetic training branch limit pending independent review',
    });
  }
  if (!await prisma.nidhiDepositPolicyRevision.findFirst({ where: { tenantId, appType, notes: 'Synthetic capture limits' } })) {
    const limits = await saveDepositPolicyRevisionDraft(maker, {
      policyVersionId, effectiveFrom: day, effectiveTo: until, minimumFdMonths: 6, minimumRdMonths: 12,
      maximumMonths: 60, maximumRate: '10.00', maximumDepositLiability: '5000000.00', notes: 'Synthetic capture limits',
    });
    await submitDepositPolicyRevision(maker, limits.id);
  }
  let tax = await prisma.nidhiWithholdingPolicy.findFirst({ where: { tenantId, appType, policyCode: 'capture-resident-tax' } });
  if (!tax) {
    const newerRegime = day >= '2026-04-01';
    await dispatchPhase3Action(maker, { action: 'submitTaxPolicy', payload: {
      policyCode: 'capture-resident-tax', taxRegime: newerRegime ? 'ITA_2025' : 'ITA_1961',
      legislationRef: newerRegime ? 'Income-tax Act, 2025' : 'Income-tax Act, 1961',
      statutorySectionRef: newerRegime ? 'Section 393 Table Item' : 'Section 194A',
      residencyType: 'RESIDENT', payeeCategory: 'RESIDENT_INDIVIDUAL', thresholdAmount: '50000.00',
      ratePct: '10.00', missingPanRatePct: '20.00', appliesFrom: day, appliesUntil: until,
      caEvidenceRef: 'synthetic-training-tax-review',
    } });
    tax = await prisma.nidhiWithholdingPolicy.findFirstOrThrow({ where: { tenantId, appType, policyCode: 'capture-resident-tax' } });
  }
  if (!tax.approvedAt) await dispatchPhase3Action(checker, { action: 'reviewTaxPolicy', payload: {
    policyId: tax.id, action: 'APPROVE', reason: 'Approved synthetic training tax policy',
  } });
  if (!await prisma.nidhiClosurePolicyRevision.findFirst({ where: { tenantId, appType, policyCode: 'capture-fd-closure' } })) {
    await dispatchPhase3Action(maker, { action: 'submitClosurePolicy', payload: {
      policyCode: 'capture-fd-closure', depositKind: 'FD', effectiveFrom: day, effectiveTo: until,
      minLockInMonths: 3, noInterestBeforeMonths: 6, penaltyRateReductionPct: '2.00',
      elapsedRateSchedule: [{ fromMonths: 6, toMonths: 60, annualRate: '8.00' }],
    } });
  }
  let disclosure = await prisma.nidhiDisclosureTemplateRevision.findFirst({ where: { tenantId, appType, templateCode: 'capture-deposit-disclosure' } });
  if (!disclosure) {
    await dispatchPhase3Action(maker, { action: 'submitDisclosureTemplate', payload: {
      templateCode: 'capture-deposit-disclosure', category: 'DISCLOSURES', depositKind: 'ALL', language: 'en',
      effectiveFrom: day, effectiveTo: until, title: 'Synthetic deposit disclosure',
      regulatoryClauseRefs: ['WP29-CLAUSE-D-12'], requiredNotices: ['Training fixture only'],
      bodyMarkdown: 'This document is provided for synthetic sandbox onboarding. Review the scheme, nomination, settlement and withdrawal terms before recording the member’s acceptance.',
    } });
    disclosure = await prisma.nidhiDisclosureTemplateRevision.findFirstOrThrow({ where: { tenantId, appType, templateCode: 'capture-deposit-disclosure' } });
  }
  if (!disclosure.approvedAt) await dispatchPhase3Action(checker, { action: 'reviewDisclosureTemplate', payload: {
    templateId: disclosure.id, action: 'APPROVE', businessDate: day,
  } });
}
