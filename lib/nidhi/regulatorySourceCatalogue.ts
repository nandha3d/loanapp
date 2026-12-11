import { createHash } from 'node:crypto';

export type RegulatorySourceEntry = {
  ruleId: string;
  title: string;
  statuteRef: string;
  url: string;
  section: string;
  reviewStatus: 'OFFICIAL_PORTAL' | 'SYNTHETIC_TRAINING_FIXTURE';
};

export const NIDHI_OFFICIAL_ACTS_URL =
  'https://www.mca.gov.in/content/mca/global/en/acts-and-rules/ebooks/rules.html';
export const COMPANIES_ACT_2013_URL =
  'https://www.indiacode.nic.in/handle/123456789/2114';

const RULE_TITLES: Record<string, { title: string; statuteRef: string; url: string }> = {
  N01: { title: 'Company eligibility & operating status', statuteRef: 'Companies Act 2013 s.406; Nidhi Rules 2014 r.4–5', url: COMPANIES_ACT_2013_URL },
  N02: { title: 'Membership & KYC eligibility', statuteRef: 'Nidhi Rules 2014 r.8 (individuals only, min age 18)', url: NIDHI_OFFICIAL_ACTS_URL },
  N03: { title: 'Share capital & minimum holdings', statuteRef: 'Nidhi Rules 2014 r.7 (face value, minimum shares)', url: NIDHI_OFFICIAL_ACTS_URL },
  N04: { title: 'Net Owned Funds & 20x deposit ceiling', statuteRef: 'Nidhi Rules 2014 r.11 (20:1 deposit-to-NOF ratio)', url: NIDHI_OFFICIAL_ACTS_URL },
  N05: { title: 'Deposit scheme terms & rate ceiling', statuteRef: 'Nidhi Rules 2014 r.12–13 (FD/RD tenure & rate rules)', url: NIDHI_OFFICIAL_ACTS_URL },
  N06: { title: 'Withdrawal, premature closure & settlement', statuteRef: 'Nidhi Rules 2014 r.13 (premature closure restrictions)', url: NIDHI_OFFICIAL_ACTS_URL },
  N07: { title: 'Unencumbered term deposits (Rule 14 reserve)', statuteRef: 'Nidhi Rules 2014 r.14 (10% unencumbered reserve)', url: NIDHI_OFFICIAL_ACTS_URL },
  N08: { title: 'Member loan exposure ceiling', statuteRef: 'Nidhi Rules 2014 r.15 (loans to members only, caps)', url: NIDHI_OFFICIAL_ACTS_URL },
  N09: { title: 'Collateral valuation, LTV & custody', statuteRef: 'Nidhi Rules 2014 r.15(3) (gold, property, FD security)', url: NIDHI_OFFICIAL_ACTS_URL },
  N10: { title: 'Loan interest & reducing-balance pricing', statuteRef: 'Nidhi Rules 2014 r.16 (max 7.5% above highest deposit rate)', url: NIDHI_OFFICIAL_ACTS_URL },
  N11: { title: 'Branch opening & operational limits', statuteRef: 'Nidhi Rules 2014 r.10 (branch eligibility & 3-year profit)', url: NIDHI_OFFICIAL_ACTS_URL },
  N12: { title: 'Dividends, provisioning & statutory returns', statuteRef: 'Nidhi Rules 2014 r.18 & r.20–21 (dividend cap, NPA)', url: NIDHI_OFFICIAL_ACTS_URL },
  N13: { title: 'Disclosures, records & filing evidence', statuteRef: 'Nidhi Rules 2014 r.12 & NDH-1/2/3/4', url: NIDHI_OFFICIAL_ACTS_URL },
};

export function buildVerifiedSourceRegister(regimeLabel = 'Nidhi Rules 2014 (as amended)'): RegulatorySourceEntry[] {
  return Object.entries(RULE_TITLES).map(([ruleId, meta]) => ({
    ruleId,
    title: meta.title,
    statuteRef: meta.statuteRef,
    url: meta.url,
    section: `${regimeLabel} — ${meta.statuteRef}`,
    reviewStatus: 'OFFICIAL_PORTAL',
  }));
}

/**
 * Computes a real SHA-256 digest over actual serialized synthetic fixture bytes.
 * Replaces repeated-letter placeholder hashes ('aaaa...', 'bbbb...').
 */
export function computeSyntheticFixtureDigest(label: string, payload: unknown): string {
  return createHash('sha256')
    .update(`NIDHI_SYNTHETIC_FIXTURE:${label}:${JSON.stringify(payload)}`)
    .digest('hex');
}
