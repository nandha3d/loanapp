export type RegulatorySourceClass =
  | 'PRIMARY_ACT'
  | 'PRINCIPAL_RULES'
  | 'AMENDMENT'
  | 'EXTERNAL_DIRECTIVE'
  | 'ADVISORY'
  | 'SECONDARY_LOCATOR'
  | 'DISCOVERY_PORTAL';

export type RegulatorySourceEntry = {
  sourceId?: string;
  ruleId: string;
  title: string;
  statuteRef: string;
  url: string;
  section: string;
  reviewStatus: 'OFFICIAL_PORTAL' | 'OFFICIAL_ARCHIVE_PENDING' | 'SYNTHETIC_TRAINING_FIXTURE' | 'MISSING_EXACT_ARTIFACT';
};

export type RegulatorySourceCategory = 'FINANCIAL' | 'LEGAL' | 'ADVISORY_OR_SECONDARY';

export type OfficialRegulatorySourceSpec = {
  sourceCode: string;
  title: string;
  issuer: string;
  notificationNumber: string;
  datesToVerify: string;
  notificationDate: string | null;
  commencementDate: string | null;
  originalUrl: string;
  candidateUrl?: string;
  sourceClass: RegulatorySourceClass;
  sourceCategory: RegulatorySourceCategory;
  isAuthoritativeSource: boolean;
  isPortalOnly: boolean;
  defaultVerificationState:
    | 'PENDING_ARCHIVE'
    | 'PENDING_PAGE_VERIFICATION'
    | 'MISSING_EXACT_ARTIFACT'
    | 'SECONDARY_ONLY'
    | 'ADVISORY_ONLY'
    | 'BROKEN_LINK';
  pagesNote: string;
  verificationNote: string;
  liveAuditStatus?: string;
};

export const NIDHI_OFFICIAL_ACTS_URL =
  'https://www.indiacode.nic.in/handle/123456789/2114';
export const COMPANIES_ACT_2013_URL =
  'https://www.indiacode.nic.in/handle/123456789/2114';
export const CANDIDATE_COMPANIES_ACT_2013_URL =
  'https://indiacode.gov.in/act/f5bbbf6b-4247-400f-80fa-38c605132a8f/sections';
export const NIDHI_RULES_2014_URL =
  'https://thc.nic.in/Central%20Governmental%20Rules/Nidhi%20Rules%2C2014.pdf';
export const NIDHI_AMENDMENT_2022_URL =
  'https://www.mca.gov.in/bin/dms/getdocument?mds=LTZyclKMNK0LX6JwM%252BaPeA%253D%253D&type=open';
export const NIDHI_AMENDMENT_2024_URL =
  'https://egazette.gov.in/WriteReadData/2024/255487.pdf';
export const RBI_NBFC_DIRECTIONS_URL =
  'https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=12958';

export const ALLOWED_REGULATORY_HOSTS = new Set([
  'www.indiacode.nic.in',
  'indiacode.gov.in',
  'www.indiacode.gov.in',
  'thc.nic.in',
  'www.mca.gov.in',
  'egazette.gov.in',
  'www.rbi.org.in',
  'www.pib.gov.in',
]);

export function resolveSourceCategory(
  sourceCode: string,
  sourceClass: RegulatorySourceClass | string,
): RegulatorySourceCategory {
  const code = sourceCode.trim().toUpperCase();
  if (code === 'SRC-RBI' || sourceClass === 'EXTERNAL_DIRECTIVE') return 'FINANCIAL';
  if (['ADVISORY', 'SECONDARY_LOCATOR', 'DISCOVERY_PORTAL'].includes(sourceClass)) {
    return 'ADVISORY_OR_SECONDARY';
  }
  return 'LEGAL';
}

export const REGULATORY_SOURCE_INVENTORY: readonly OfficialRegulatorySourceSpec[] = [
  {
    sourceCode: 'SRC-ACT',
    title: 'Companies Act, 2013 — Section 406 and applicable provisions',
    issuer: 'Ministry of Law & Justice / India Code',
    notificationNumber: 'Act 18 of 2013',
    datesToVerify: '2013; verify section 406 amendment commencement dates',
    notificationDate: '2013-08-29',
    commencementDate: '2014-04-01',
    originalUrl: COMPANIES_ACT_2013_URL,
    candidateUrl: CANDIDATE_COMPANIES_ACT_2013_URL,
    sourceClass: 'PRIMARY_ACT',
    sourceCategory: 'LEGAL',
    isAuthoritativeSource: true,
    isPortalOnly: false,
    defaultVerificationState: 'PENDING_ARCHIVE',
    pagesNote: 's.406 statutory power & restrictions',
    verificationNote: 'Official India Code landing record; archive exact historical & current section text.',
    liveAuditStatus: 'REDIRECTED_HOMEPAGE: https://indiacode.gov.in/ (2026-12-21)',
  },
  {
    sourceCode: 'SRC-2014',
    title: 'Nidhi Rules, 2014 (Principal Rules)',
    issuer: 'Ministry of Corporate Affairs',
    notificationNumber: 'G.S.R. 258(E)',
    datesToVerify: 'Commencement 2014-04-01; publication metadata reconcile',
    notificationDate: '2014-03-31',
    commencementDate: '2014-04-01',
    originalUrl: NIDHI_RULES_2014_URL,
    sourceClass: 'PRINCIPAL_RULES',
    sourceCategory: 'LEGAL',
    isAuthoritativeSource: true,
    isPortalOnly: false,
    defaultVerificationState: 'PENDING_PAGE_VERIFICATION',
    pagesNote: 'Rules 1–25 principal text',
    verificationNote: 'Government-hosted collection; isolate principal notification and verify exact page citations.',
    liveAuditStatus: 'OK_PDF_200: 5.29 MB application/pdf (2026-12-21)',
  },
  {
    sourceCode: 'SRC-2019',
    title: 'Nidhi (Amendment) Rules, 2019',
    issuer: 'Ministry of Corporate Affairs',
    notificationNumber: 'G.S.R. 467(E)',
    datesToVerify: '2019-07-01 notification; 2019-08-15 commencement',
    notificationDate: '2019-07-01',
    commencementDate: '2019-08-15',
    originalUrl: 'https://www.mca.gov.in/Ministry/pdf/NidhiRules_01072019.pdf',
    sourceClass: 'AMENDMENT',
    sourceCategory: 'LEGAL',
    isAuthoritativeSource: true,
    isPortalOnly: false,
    defaultVerificationState: 'PENDING_ARCHIVE',
    pagesNote: 'Amends Rules 2, 3, 3A, 4, 5, 12, 23A & forms',
    verificationNote: 'Official indexed PDF; retrieve and verify exact bytes and page citations.',
    liveAuditStatus: 'HTTP_403_WAF_BLOCK: manual official upload required (2026-12-21)',
  },
  {
    sourceCode: 'SRC-2020A',
    title: 'Nidhi (Amendment) Rules, 2020 (Forms)',
    issuer: 'Ministry of Corporate Affairs',
    notificationNumber: 'G.S.R. 81(E)',
    datesToVerify: '2020-02; verify publication and effect',
    notificationDate: '2020-02-03',
    commencementDate: '2020-02-10',
    originalUrl: 'https://www.mca.gov.in/Ministry/pdf/Rules2_04022020.pdf',
    sourceClass: 'AMENDMENT',
    sourceCategory: 'LEGAL',
    isAuthoritativeSource: true,
    isPortalOnly: false,
    defaultVerificationState: 'PENDING_ARCHIVE',
    pagesNote: 'NDH-1 / NDH-2 / NDH-3 forms revision',
    verificationNote: 'Official indexed form amendment; reconcile with subsequent Gazette amendment notes.',
    liveAuditStatus: 'HTTP_403_WAF_BLOCK: manual official upload required (2026-12-21)',
  },
  {
    sourceCode: 'SRC-2020B',
    title: 'Nidhi (Second Amendment) Rules, 2020',
    issuer: 'Ministry of Corporate Affairs',
    notificationNumber: 'G.S.R. 114(E)',
    datesToVerify: '2020-02-14 notification; verify commencement',
    notificationDate: '2020-02-14',
    commencementDate: null,
    originalUrl: 'https://egazette.gov.in/',
    sourceClass: 'DISCOVERY_PORTAL',
    sourceCategory: 'ADVISORY_OR_SECONDARY',
    isAuthoritativeSource: false,
    isPortalOnly: true,
    defaultVerificationState: 'MISSING_EXACT_ARTIFACT',
    pagesNote: 'Pending exact Gazette PDF',
    verificationNote: 'Discovery portal link only; exact notification PDF missing — cannot auto-activate.',
    liveAuditStatus: 'TLS_UNABLE_TO_VERIFY_LEAF_SIGNATURE + PORTAL_HOMEPAGE_ONLY (2026-12-21)',
  },
  {
    sourceCode: 'SRC-2022',
    title: 'Nidhi (Amendment) Rules, 2022',
    issuer: 'Ministry of Corporate Affairs',
    notificationNumber: 'G.S.R. 301(E); Gazette 235215',
    datesToVerify: '2022-04-19 publication/commencement',
    notificationDate: '2022-04-19',
    commencementDate: '2022-04-19',
    originalUrl: NIDHI_AMENDMENT_2022_URL,
    sourceClass: 'AMENDMENT',
    sourceCategory: 'LEGAL',
    isAuthoritativeSource: true,
    isPortalOnly: false,
    defaultVerificationState: 'PENDING_PAGE_VERIFICATION',
    pagesNote: 'English text starts p.7; inserts Rule 3B, amends Rules 3, 4, 5, 6, 8, 9, 10, 14, 15, 20, 23A/B',
    verificationNote: 'Official PDF text retrieved; English pages start page 7 (1-based); full archive upload pending.',
    liveAuditStatus: 'HTTP_403_WAF_BLOCK: manual official upload required (2026-12-21)',
  },
  {
    sourceCode: 'SRC-2023',
    title: 'Nidhi (Amendment) Rules, 2023 (Forms)',
    issuer: 'Ministry of Corporate Affairs',
    notificationNumber: 'G.S.R. 35(E)',
    datesToVerify: '2023-01-20 notification; verify commencement',
    notificationDate: '2023-01-20',
    commencementDate: '2023-01-23',
    originalUrl: 'https://egazette.gov.in/WriteReadData/2023/242165.pdf',
    sourceClass: 'AMENDMENT',
    sourceCategory: 'LEGAL',
    isAuthoritativeSource: true,
    isPortalOnly: false,
    defaultVerificationState: 'PENDING_PAGE_VERIFICATION',
    pagesNote: 'NDH-1..4 & NDH-5 revision',
    verificationNote: 'Official eGazette path indexed via ICSI supplement; direct byte archival required.',
    liveAuditStatus: 'TLS_UNABLE_TO_VERIFY_LEAF_SIGNATURE: manual official upload required (2026-12-21)',
  },
  {
    sourceCode: 'SRC-2024',
    title: 'Nidhi (Amendment) Rules, 2024',
    issuer: 'Ministry of Corporate Affairs',
    notificationNumber: 'G.S.R. 413(E); Gazette 255487',
    datesToVerify: '2024-07-16 notification; publication effective date verify (Gazette ID 17 July)',
    notificationDate: '2024-07-16',
    commencementDate: '2024-07-17',
    originalUrl: NIDHI_AMENDMENT_2024_URL,
    sourceClass: 'AMENDMENT',
    sourceCategory: 'LEGAL',
    isAuthoritativeSource: true,
    isPortalOnly: false,
    defaultVerificationState: 'PENDING_PAGE_VERIFICATION',
    pagesNote: 'English p.2 — Rule 4(5) naming & declaration constraint',
    verificationNote: 'Official PDF English page 2 visually checked; amends Rule 4(5). Archive upload pending.',
    liveAuditStatus: 'TLS_UNABLE_TO_VERIFY_LEAF_SIGNATURE: manual official upload required (2026-12-21)',
  },
  {
    sourceCode: 'SRC-RBI',
    title: 'RBI Master Direction — NBFC Acceptance of Public Deposits (Reserve Bank) Directions',
    issuer: 'Reserve Bank of India',
    notificationNumber: 'RBI Master Direction (id=12958)',
    datesToVerify: '2025-11-28; check amendments and commencement for Rule 13(5)',
    notificationDate: '2025-11-28',
    commencementDate: '2025-11-28',
    originalUrl: RBI_NBFC_DIRECTIONS_URL,
    sourceClass: 'EXTERNAL_DIRECTIVE',
    sourceCategory: 'FINANCIAL',
    isAuthoritativeSource: true,
    isPortalOnly: false,
    defaultVerificationState: 'PENDING_ARCHIVE',
    pagesNote: 'Referenced ceiling under Nidhi Rule 13(5)',
    verificationNote: 'Operative reference for NBFC public deposit interest ceiling; verify latest amendment before activation.',
    liveAuditStatus: 'OK_HTML_200 (2026-12-21)',
  },
  {
    sourceCode: 'SRC-RBI-FAQ',
    title: 'RBI FAQs on Non-Banking Financial Companies (Explanatory)',
    issuer: 'Reserve Bank of India',
    notificationNumber: 'RBI FAQ Id=92',
    datesToVerify: 'Check currency; explanatory only',
    notificationDate: null,
    commencementDate: null,
    originalUrl: 'https://www.rbi.org.in/scripts/FAQView.aspx?Id=92',
    sourceClass: 'SECONDARY_LOCATOR',
    sourceCategory: 'ADVISORY_OR_SECONDARY',
    isAuthoritativeSource: false,
    isPortalOnly: false,
    defaultVerificationState: 'SECONDARY_ONLY',
    pagesNote: 'Mentions 12.5% NBFC ceiling lead; not operative law',
    verificationNote: 'Secondary research lead only; never activate a literal cap solely from FAQ.',
    liveAuditStatus: 'OK_HTML_200 (2026-12-21)',
  },
  {
    sourceCode: 'SRC-2026-ADV',
    title: 'MCA Public Advisory on Nidhi Companies',
    issuer: 'Press Information Bureau / MCA',
    notificationNumber: 'PIB PRID 2314436',
    datesToVerify: '2026-09-24',
    notificationDate: '2026-09-24',
    commencementDate: null,
    originalUrl: 'https://www.pib.gov.in/PressReleasePage.aspx?PRID=2314436&lang=1&reg=48',
    sourceClass: 'ADVISORY',
    sourceCategory: 'ADVISORY_OR_SECONDARY',
    isAuthoritativeSource: false,
    isPortalOnly: false,
    defaultVerificationState: 'ADVISORY_ONLY',
    pagesNote: 'Public disclosure & NDH-4 awareness advisory',
    verificationNote: 'Advisory communication only; not a statutory amendment.',
    liveAuditStatus: 'OK_HTML_200: 33.7 KB (2026-12-21)',
  },
  {
    sourceCode: 'SRC-READ',
    title: 'Consolidated Nidhi Rules through 2022 (Secondary Reading Aid)',
    issuer: 'Secondary legal compiler',
    notificationNumber: 'Secondary consolidated text',
    datesToVerify: 'Through 2022-04-19',
    notificationDate: null,
    commencementDate: null,
    originalUrl: 'https://www.legitquest.com/act/nidhi-rules-2014/9bbb',
    sourceClass: 'SECONDARY_LOCATOR',
    sourceCategory: 'ADVISORY_OR_SECONDARY',
    isAuthoritativeSource: false,
    isPortalOnly: false,
    defaultVerificationState: 'SECONDARY_ONLY',
    pagesNote: 'Non-authoritative reading convenience only',
    verificationNote: 'Secondary aid; do not publish as sole legal authority.',
    liveAuditStatus: 'OK_HTML_200 (2026-12-21)',
  },
  {
    sourceCode: 'SRC-2023-LEAD',
    title: 'ICSI Executive/SBILL Syllabus Supplement (Locator)',
    issuer: 'ICSI',
    notificationNumber: 'SBILL_Supplement_Dec_2025',
    datesToVerify: 'Locator only for 2023/2024 Gazette numbers',
    notificationDate: null,
    commencementDate: null,
    originalUrl: 'https://www.icsi.edu/media/webmodules/Academics/SBILL_Supplement_Dec_2025.pdf',
    sourceClass: 'SECONDARY_LOCATOR',
    sourceCategory: 'ADVISORY_OR_SECONDARY',
    isAuthoritativeSource: false,
    isPortalOnly: false,
    defaultVerificationState: 'BROKEN_LINK',
    pagesNote: 'Secondary locator for eGazette IDs',
    verificationNote: 'HTTP 404 detected on 2026-12-21. Replace via statutory source correction workflow.',
    liveAuditStatus: 'BROKEN_LINK_404 (2026-12-21)',
  },
] as const;

export const COMPATIBILITY_GROUP_METADATA: Record<
  string,
  { title: string; statuteRef: string; sourceCode: string; url: string }
> = {
  N01: {
    title: 'Company declaration, cohort & prohibited activities',
    statuteRef: 'Companies Act 2013 s.406; Nidhi Rules 2014 rr.2, 3A, 3B, 4, 5, 6, 23A, 23B',
    sourceCode: 'SRC-ACT',
    url: COMPANIES_ACT_2013_URL,
  },
  N02: {
    title: 'Member eligibility, minor guardian & KYC proof',
    statuteRef: 'Nidhi Rules 2014 rr.6(f),(h), 8(1)–(3), 12(3)–(4)',
    sourceCode: 'SRC-2014',
    url: NIDHI_RULES_2014_URL,
  },
  N03: {
    title: 'Share denomination, holdings & cumulative transfers',
    statuteRef: 'Nidhi Rules 2014 rr.7(1)–(3), 8(4)',
    sourceCode: 'SRC-2014',
    url: NIDHI_RULES_2014_URL,
  },
  N04: {
    title: 'Audited Net Owned Funds (NOF) & 20:1 deposit capacity',
    statuteRef: 'Nidhi Rules 2014 rr.3(1)(d), 4(1), 9, 11(1)–(4)',
    sourceCode: 'SRC-2022',
    url: NIDHI_AMENDMENT_2022_URL,
  },
  N05: {
    title: 'FD/RD tenure, savings interest cap & RBI ceiling',
    statuteRef: 'Nidhi Rules 2014 rr.13(1)–(5); RBI Public Deposit Directions',
    sourceCode: 'SRC-RBI',
    url: RBI_NBFC_DIRECTIONS_URL,
  },
  N06: {
    title: 'Premature deposit closure, maturity & death claims',
    statuteRef: 'Nidhi Rules 2014 r.13(6)(a)–(c) & proviso',
    sourceCode: 'SRC-2014',
    url: NIDHI_RULES_2014_URL,
  },
  N07: {
    title: 'Unencumbered term deposits (Rule 14 10% historical reserve)',
    statuteRef: 'Nidhi Rules 2014 r.14 & proviso (2nd preceding month last working day)',
    sourceCode: 'SRC-2014',
    url: NIDHI_RULES_2014_URL,
  },
  N08: {
    title: 'Member & audited deposit-tier loan exposure caps',
    statuteRef: 'Nidhi Rules 2014 r.15(1)–(3)',
    sourceCode: 'SRC-2014',
    url: NIDHI_RULES_2014_URL,
  },
  N09: {
    title: 'Secured loan collateral eligibility, custody & LTV ceilings',
    statuteRef: 'Nidhi Rules 2014 r.15(4)(a)–(c) & r.20(6)(d)',
    sourceCode: 'SRC-2014',
    url: NIDHI_RULES_2014_URL,
  },
  N10: {
    title: 'Loan interest spread (7.5% above deposit rate) & equal class pricing',
    statuteRef: 'Nidhi Rules 2014 r.16',
    sourceCode: 'SRC-2014',
    url: NIDHI_RULES_2014_URL,
  },
  N11: {
    title: 'Branch opening, closure & field collection controls',
    statuteRef: 'Nidhi Rules 2014 rr.6, 10(1)–(7)',
    sourceCode: 'SRC-2022',
    url: NIDHI_AMENDMENT_2022_URL,
  },
  N12: {
    title: 'Dividends, mortgage/jewel NPA provisioning, officers & statutory returns',
    statuteRef: 'Nidhi Rules 2014 rr.17–25 & NDH-1..5 forms',
    sourceCode: 'SRC-2023',
    url: 'https://egazette.gov.in/WriteReadData/2023/242165.pdf',
  },
  N13: {
    title: 'Disclosures, application attestations & filing evidence',
    statuteRef: 'Nidhi Rules 2014 r.12(1)–(4) & statutory records',
    sourceCode: 'SRC-2014',
    url: NIDHI_RULES_2014_URL,
  },
};

export type RegulatoryUrlDefect =
  | 'INVALID_SYNTAX'
  | 'UNSAFE_SCHEME'
  | 'RESERVED_EXAMPLE_DOMAIN'
  | 'BROKEN_LEGACY_MCA_PATH'
  | 'PORTAL_HOMEPAGE_ONLY';

const RESERVED_DOMAIN_RE = /(?:^|\.)(?:example|invalid|test|localhost|localdomain)(?:$|\.)/i;
const BROKEN_MCA_PATH_RE = /mca\.gov\.in\/nidhi-rules/i;
const PORTAL_ONLY_URL_RE = /^https?:\/\/(?:www\.)?(?:egazette\.gov\.in|indiacode\.gov\.in)\/?$/i;
const PRIVATE_DISPLAY_HOST_RE = /^(?:localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.|\[?::1\]?|0\.0\.0\.0)/i;

export function classifyRegulatoryUrlDefect(rawUrl: string | null | undefined): RegulatoryUrlDefect | null {
  if (!rawUrl || !rawUrl.trim()) return 'INVALID_SYNTAX';
  const trimmed = rawUrl.trim();
  if (BROKEN_MCA_PATH_RE.test(trimmed)) return 'BROKEN_LEGACY_MCA_PATH';
  if (PORTAL_ONLY_URL_RE.test(trimmed)) return 'PORTAL_HOMEPAGE_ONLY';
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return 'INVALID_SYNTAX';
  }
  if (parsed.protocol !== 'https:') return 'UNSAFE_SCHEME';
  if (RESERVED_DOMAIN_RE.test(parsed.hostname)) return 'RESERVED_EXAMPLE_DOMAIN';
  return null;
}

export function isInvalidRegulatoryUrl(rawUrl: string | null | undefined): boolean {
  const defect = classifyRegulatoryUrlDefect(rawUrl);
  return defect !== null && defect !== 'PORTAL_HOMEPAGE_ONLY';
}

export function isSafeDisplayRegulatoryUrl(rawUrl: string | null | undefined): boolean {
  if (!rawUrl || !rawUrl.trim()) return false;
  if (classifyRegulatoryUrlDefect(rawUrl) !== null) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:' && !PRIVATE_DISPLAY_HOST_RE.test(parsed.hostname);
  } catch {
    return false;
  }
}

export function buildPendingSourceRegister(regimeLabel = 'Nidhi Rules 2014 (as amended)'): RegulatorySourceEntry[] {
  return Object.entries(COMPATIBILITY_GROUP_METADATA).map(([ruleId, meta]) => ({
    sourceId: meta.sourceCode,
    ruleId,
    title: meta.title,
    statuteRef: meta.statuteRef,
    url: meta.url,
    section: `${regimeLabel} — ${meta.statuteRef}`,
    reviewStatus: 'OFFICIAL_ARCHIVE_PENDING',
  }));
}

/** Backwards-compatible alias delegating to buildPendingSourceRegister (STABLE-1). */
export function buildVerifiedSourceRegister(regimeLabel = 'Nidhi Rules 2014 (as amended)'): RegulatorySourceEntry[] {
  return buildPendingSourceRegister(regimeLabel);
}
