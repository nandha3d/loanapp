export type DuplicateScreenApplicant = {
  name: string;
  phone: string;
  pan?: string | null;
  aadhaarLast4?: string | null;
  dateOfBirth?: string | null;
  customerCode?: string | null;
};

export type ExistingDuplicateRecord = {
  id: string;
  customerCode: string;
  name: string;
  phone: string;
  pan?: string | null;
  aadhaarLast4?: string | null;
  memberNumber?: string | null;
  dateOfBirth?: string | null;
};

export type DuplicateMatchCandidate = {
  existingCustomerId: string;
  customerCode: string;
  memberNumber: string | null;
  maskedName: string;
  maskedPhone: string;
  matchType: 'EXACT' | 'FUZZY';
  score: number;
  reasons: string[];
};

function normalizeName(value: string | null | undefined): string {
  return (value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizePhoneTail(value: string | null | undefined): string {
  const digits = (value ?? '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

function normalizePan(value: string | null | undefined): string {
  return (value ?? '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

function maskTail(value: string | null | undefined, visible = 4): string {
  const raw = (value ?? '').trim();
  if (!raw) return '-';
  if (raw.length <= visible) return '*'.repeat(raw.length);
  return `${'*'.repeat(Math.max(4, raw.length - visible))}${raw.slice(-visible)}`;
}

function maskName(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length <= 2) return '*'.repeat(trimmed.length);
  return `${trimmed.slice(0, 2)}${'*'.repeat(Math.min(6, Math.max(2, trimmed.length - 3)))}${trimmed.slice(-1)}`;
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

function tokenJaccard(a: string, b: string): number {
  const setA = new Set(a.split(' ').filter(Boolean));
  const setB = new Set(b.split(' ').filter(Boolean));
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersect = 0;
  for (const t of setA) {
    if (setB.has(t)) intersect++;
  }
  return intersect / (setA.size + setB.size - intersect);
}

export function findMemberDuplicateCandidates(
  applicant: DuplicateScreenApplicant,
  existing: readonly ExistingDuplicateRecord[],
  excludeCustomerId?: string,
): DuplicateMatchCandidate[] {
  const appPan = normalizePan(applicant.pan);
  const appPhone = normalizePhoneTail(applicant.phone);
  const appName = normalizeName(applicant.name);
  const appDob = (applicant.dateOfBirth ?? '').trim();
  const appAadhaar = (applicant.aadhaarLast4 ?? '').trim();
  const appCode = (applicant.customerCode ?? '').trim().toLowerCase();

  const matches: DuplicateMatchCandidate[] = [];
  for (const row of existing) {
    if (excludeCustomerId && row.id === excludeCustomerId) continue;
    const reasons: string[] = [];
    let exact = false;
    let score = 0;

    const rowPan = normalizePan(row.pan);
    if (appPan && rowPan && appPan === rowPan) {
      exact = true;
      score = 100;
      reasons.push('EXACT_PAN_MATCH');
    }
    const rowPhone = normalizePhoneTail(row.phone);
    if (appPhone && rowPhone && appPhone === rowPhone) {
      exact = true;
      score = Math.max(score, 95);
      reasons.push('EXACT_PHONE_MATCH');
    }
    if (appCode && row.customerCode.trim().toLowerCase() === appCode) {
      exact = true;
      score = Math.max(score, 100);
      reasons.push('EXACT_CUSTOMER_CODE');
    }

    const rowName = normalizeName(row.name);
    if (!exact && appName && rowName) {
      const dist = levenshtein(appName, rowName);
      const jacc = tokenJaccard(appName, rowName);
      const nameSimilar = dist <= 2 || jacc >= 0.8;
      const dobMatch = Boolean(appDob && row.dateOfBirth && appDob === row.dateOfBirth.trim());
      const aadhaarMatch = Boolean(appAadhaar && row.aadhaarLast4 && appAadhaar === row.aadhaarLast4.trim());
      if (nameSimilar && (dobMatch || aadhaarMatch || dist <= 1)) {
        score = Math.max(score, dobMatch || aadhaarMatch ? 85 : 70);
        reasons.push('FUZZY_NAME_MATCH');
        if (dobMatch) reasons.push('MATCHING_DATE_OF_BIRTH');
        if (aadhaarMatch) reasons.push('MATCHING_AADHAAR_LAST4');
      }
    }

    if (reasons.length > 0) {
      matches.push({
        existingCustomerId: row.id,
        customerCode: row.customerCode,
        memberNumber: row.memberNumber ?? null,
        maskedName: maskName(row.name),
        maskedPhone: maskTail(row.phone, 4),
        matchType: exact ? 'EXACT' : 'FUZZY',
        score,
        reasons,
      });
    }
  }

  return matches.sort((a, b) => b.score - a.score);
}
