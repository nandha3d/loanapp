import assert from 'node:assert/strict';
import { test } from 'node:test';
import { en } from '../i18n/en';
import { hi } from '../i18n/hi';
import { kn } from '../i18n/kn';
import { ml } from '../i18n/ml';
import { ta } from '../i18n/ta';
import { te } from '../i18n/te';
import {
  isProfessionalGrantActive,
  resolveStatutorySourcePermissions,
  type NidhiProfessionalGrant,
} from '../lib/nidhi/authority';
import {
  ALLOWED_REGULATORY_HOSTS,
  CANDIDATE_COMPANIES_ACT_2013_URL,
  REGULATORY_SOURCE_INVENTORY,
  resolveSourceCategory,
} from '../lib/nidhi/regulatorySourceCatalogue';
import { validateRegulatorySourceUrl } from '../lib/nidhi/regulatory/sourceLibrary';

const LOCALES = { en, ta, hi, te, kn, ml } as const;

test('P1-R01-B: catalogue has 13 sources, correct categories, indiacode.gov.in allowlisted, and SRC-2023-LEAD flagged BROKEN_LINK', () => {
  assert.equal(REGULATORY_SOURCE_INVENTORY.length, 13);
  assert.ok(ALLOWED_REGULATORY_HOSTS.has('indiacode.gov.in'));
  assert.equal(resolveSourceCategory('SRC-RBI', 'EXTERNAL_DIRECTIVE'), 'FINANCIAL');
  assert.equal(resolveSourceCategory('SRC-2014', 'PRINCIPAL_RULES'), 'LEGAL');
  assert.equal(resolveSourceCategory('SRC-2026-ADV', 'ADVISORY'), 'ADVISORY_OR_SECONDARY');
  assert.equal(resolveSourceCategory('SRC-2020B', 'DISCOVERY_PORTAL'), 'ADVISORY_OR_SECONDARY');

  const broken = REGULATORY_SOURCE_INVENTORY.find((s) => s.sourceCode === 'SRC-2023-LEAD');
  assert.ok(broken);
  assert.equal(broken.defaultVerificationState, 'BROKEN_LINK');

  // P1-R01: root discovery homepage is rejected for operative PRIMARY_ACT, exact act path allowed (pending archive)
  assert.equal(validateRegulatorySourceUrl('https://indiacode.gov.in/', 'PRIMARY_ACT').valid, false);
  assert.equal(validateRegulatorySourceUrl(CANDIDATE_COMPANIES_ACT_2013_URL, 'PRIMARY_ACT').valid, true);
  assert.equal(validateRegulatorySourceUrl('http://www.mca.gov.in/test.pdf', 'AMENDMENT').valid, false);
  assert.equal(validateRegulatorySourceUrl('https://127.0.0.1/test.pdf', 'AMENDMENT').valid, false);
  assert.equal(validateRegulatorySourceUrl('https://egazette.gov.in/', 'AMENDMENT').valid, false);
});

test('P1-R01-E: authority matrix enforces strict separation between Super Admin, Checker, CA, and CS/Legal', () => {
  // Super Admin has NO automatic source-approval or professional certification authority
  const superadmin = resolveStatutorySourcePermissions({
    staffRole: 'superadmin',
    isReadOnlyViewer: false,
    reviewerRole: null,
    delegatedSourceApproval: false,
    designations: [],
    verifiedDesignations: [],
    isProductionMode: false,
  });
  assert.equal(superadmin.canView, true);
  assert.equal(superadmin.canReportBrokenUrl, true);
  assert.equal(superadmin.canProposeCorrection, true);
  // Super Admin manages permissions & authorizes activation ONLY — NO upload, NO professional certification
  assert.equal(superadmin.canManageStaffPermissions, true);
  assert.equal(superadmin.canAuthorizePolicyActivation, true);
  assert.equal(superadmin.canUploadDocument, false);
  assert.equal(superadmin.canApproveFinancialSources, false);
  assert.equal(superadmin.canApproveLegalSources, false);
  assert.equal(superadmin.canApproveStatutorySources, false);
  assert.equal(superadmin.canApproveLegalInterpretation, false);
  assert.equal(superadmin.canApproveDelegatedSources, false);
  assert.equal(superadmin.canCertifyCompaniesAct, false);
  assert.equal(superadmin.canCertifyNof, false);
  assert.equal(superadmin.canOverrideProfessionalCertification, false);

  // Maker ONLY can upload/retrieve/submit regulatory sources
  const maker = resolveStatutorySourcePermissions({
    staffRole: 'admin',
    isReadOnlyViewer: false,
    reviewerRole: 'maker',
    delegatedSourceApproval: false,
    designations: [],
    verifiedDesignations: [],
    isProductionMode: false,
  });
  assert.equal(maker.canUploadDocument, true);
  assert.equal(maker.canRetrieveAndArchive, true);
  assert.equal(maker.canSubmitForReview, true);
  assert.equal(maker.canAuthorizePolicyActivation, false);
  assert.equal(maker.canApproveFinancialSources, false);
  assert.equal(maker.canApproveStatutorySources, false);
  assert.equal(maker.canApproveLegalInterpretation, false);

  // Operational Checker WITHOUT delegation cannot approve sources or certify
  const plainChecker = resolveStatutorySourcePermissions({
    staffRole: 'admin',
    isReadOnlyViewer: false,
    reviewerRole: 'checker',
    delegatedSourceApproval: false,
    designations: [],
    verifiedDesignations: [],
    isProductionMode: false,
  });
  assert.equal(plainChecker.canApproveDelegatedSources, false);
  assert.equal(plainChecker.canCertifyAuditedFinancials, false);
  assert.equal(plainChecker.canCertifyNidhiRules, false);
  assert.equal(plainChecker.canOverrideProfessionalCertification, false);

  // Operational Checker WITH delegation gets operational source approval only
  const delegatedChecker = resolveStatutorySourcePermissions({
    staffRole: 'admin',
    isReadOnlyViewer: false,
    reviewerRole: 'checker',
    delegatedSourceApproval: true,
    designations: [],
    verifiedDesignations: [],
    isProductionMode: false,
  });
  assert.equal(delegatedChecker.canApproveDelegatedSources, true);
  assert.equal(delegatedChecker.canApproveFinancialSources, false);
  assert.equal(delegatedChecker.canApproveLegalSources, false);
  assert.equal(delegatedChecker.canOverrideProfessionalCertification, false);

  // CA certifies financial sources/NOF/reserve only — NO upload, NO statutory, NO legal interpretation
  const ca = resolveStatutorySourcePermissions({
    staffRole: 'admin',
    isReadOnlyViewer: false,
    reviewerRole: null,
    delegatedSourceApproval: false,
    designations: ['chartered_accountant'],
    verifiedDesignations: ['chartered_accountant'],
    isProductionMode: true,
  });
  assert.equal(ca.canUploadDocument, false);
  assert.equal(ca.canApproveFinancialSources, true);
  assert.equal(ca.canCertifyAuditedFinancials, true);
  assert.equal(ca.canCertifyNof, true);
  assert.equal(ca.canCertifyStatutoryReserve, true);
  assert.equal(ca.canApproveStatutorySources, false);
  assert.equal(ca.canApproveLegalInterpretation, false);
  assert.equal(ca.canAuthorizePolicyActivation, false);
  assert.equal(ca.canCertifyCompaniesAct, false);
  assert.equal(ca.canOverrideProfessionalCertification, false);

  // CS certifies statutory verification ONLY — NO upload, NO financial, NO legal interpretation
  const cs = resolveStatutorySourcePermissions({
    staffRole: 'admin',
    isReadOnlyViewer: false,
    reviewerRole: null,
    delegatedSourceApproval: false,
    designations: ['company_secretary'],
    verifiedDesignations: ['company_secretary'],
    isProductionMode: true,
  });
  assert.equal(cs.canUploadDocument, false);
  assert.equal(cs.canApproveStatutorySources, true);
  assert.equal(cs.canApproveLegalSources, true);
  assert.equal(cs.canCertifyCompaniesAct, true);
  assert.equal(cs.canCertifyNidhiRules, true);
  assert.equal(cs.canApproveLegalInterpretation, false);
  assert.equal(cs.canApproveFinancialSources, false);
  assert.equal(cs.canCertifyNof, false);
  assert.equal(cs.canOverrideProfessionalCertification, false);

  // Legal Counsel handles legal interpretation ONLY — NO upload, NO financial, NO statutory verification
  const legal = resolveStatutorySourcePermissions({
    staffRole: 'admin',
    isReadOnlyViewer: false,
    reviewerRole: null,
    delegatedSourceApproval: false,
    designations: ['legal_reviewer'],
    verifiedDesignations: ['legal_reviewer'],
    isProductionMode: true,
  });
  assert.equal(legal.canUploadDocument, false);
  assert.equal(legal.canApproveLegalInterpretation, true);
  assert.equal(legal.canApproveStatutorySources, false);
  assert.equal(legal.canCertifyCompaniesAct, false);
  assert.equal(legal.canApproveFinancialSources, false);
  assert.equal(legal.canAuthorizePolicyActivation, false);
  assert.equal(legal.canOverrideProfessionalCertification, false);

  // Production blocks SYNTHETIC designations (present in designations[], absent in verifiedDesignations[])
  const syntheticCaInProd = resolveStatutorySourcePermissions({
    staffRole: 'admin',
    isReadOnlyViewer: false,
    reviewerRole: null,
    delegatedSourceApproval: false,
    designations: ['chartered_accountant'],
    verifiedDesignations: [],
    isProductionMode: true,
  });
  assert.equal(syntheticCaInProd.canApproveFinancialSources, false);
  assert.equal(syntheticCaInProd.canCertifyNof, false);
});

test('P1-R01-E: isProfessionalGrantActive enforces branch scope, expiry, revocation, and verified credential flag', () => {
  const base: NidhiProfessionalGrant = {
    id: 'prof-1',
    userId: 'u1',
    designation: 'chartered_accountant',
    branchId: 'b1',
    registrationBody: 'ICAI',
    membershipOrLicenseNo: '123456',
    credentialStatus: 'SYNTHETIC',
    credentialEvidenceId: null,
    grantedById: 'admin-1',
    grantedAt: '2026-01-01T00:00:00.000Z',
    verifiedById: null,
    verifiedAt: null,
    expiresAt: '2027-01-01T00:00:00.000Z',
    revokedAt: null,
    revokedById: null,
    reason: 'Sandbox test',
  };
  const now = new Date('2026-06-01T00:00:00.000Z');
  assert.equal(isProfessionalGrantActive(base, 'b1', { requireVerifiedCredential: false, now }), true);
  assert.equal(isProfessionalGrantActive(base, 'b1', { requireVerifiedCredential: true, now }), false);
  assert.equal(isProfessionalGrantActive(base, 'b2', { requireVerifiedCredential: false, now }), false);
  assert.equal(isProfessionalGrantActive({ ...base, revokedAt: '2026-05-01T00:00:00.000Z' }, 'b1', { now }), false);
  assert.equal(isProfessionalGrantActive({ ...base, expiresAt: '2026-05-01T00:00:00.000Z' }, 'b1', { now }), false);
  assert.equal(
    isProfessionalGrantActive({ ...base, credentialStatus: 'VERIFIED', branchId: '*' }, 'b9', { requireVerifiedCredential: true, now }),
    true,
  );
});

test('P1-R01-G: all new statutory viewer & designation keys exist across all 6 locales', () => {
  const keys = [
    'srcTabOverview',
    'srcTabDocument',
    'srcTabManage',
    'srcTabArchived',
    'srcTabApplicability',
    'srcTabReview',
    'srcTabPolicies',
    'srcTabHistory',
    'srcTabAudit',
    'srcBtnOpenOfficial',
    'srcBtnValidateUrl',
    'srcBtnReportBroken',
    'srcBtnProposeCorrection',
    'srcBtnRetrieveArchive',
    'srcBtnUploadDoc',
    'srcBtnSubmitReview',
    'srcBtnReturn',
    'srcBtnPublish',
    'srcBtnViewVersions',
    'srcBtnApproveProf',
    'srcNoOverrideNotice',
    'srcMonitorAdvisoryNotice',
    'profTabTitle',
    'profGrantBtn',
    'profDesigCa',
    'profDesigCs',
    'profDesigLegal',
    'profSeparationNote',
  ];
  for (const [locale, dict] of Object.entries(LOCALES)) {
    const nidhi = dict.nidhi as Record<string, unknown>;
    for (const key of keys) {
      assert.equal(typeof nidhi[key], 'string', `missing ${key} in ${locale}`);
      assert.ok(String(nidhi[key]).trim().length > 0, `empty ${key} in ${locale}`);
    }
  }
});
