export const NIDHI_SAFE_READ_POST_ACTIONS = new Set([
  'getMemberDetail',
  'quoteDeposit',
  'quoteRdReceipt',
  'quoteLoan',
  'quoteCollection',
  'getReceipt',
  'previewDayClose',
  'previewPeriodicPayouts',
  'previewSyntheticStatement',
  'previewCalculationTrace',
  'screenMemberDuplicates',
  'listMaturities',
  'quoteDividend',
  'getRdScheduleStatus',
  'quoteForeclosure',
  'getClosureCertificate',
  'previewWorkflow',
  'listSources',
  'getSourceDetail',
  'downloadSourceArchive',
  'listClauses',
  'comparePolicies',
  'getApplicabilityProfile',
  'previewClauseEvaluation',
  'getSnapshotDetail',
]);

export function isNidhiDemoMutationPermitted(
  workspace: { isReadOnlyViewer: boolean },
  action: string,
): boolean {
  if (!workspace.isReadOnlyViewer) return true;
  return Boolean(action) && NIDHI_SAFE_READ_POST_ACTIONS.has(action);
}

export function formatCsvRows(
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>,
): string {
  const escapeCell = (cell: string | number | boolean | null | undefined) => {
    const value = String(cell ?? '');
    const significant = value.replace(/^[\s\p{Cc}\p{Cf}]+/u, '');
    const unsafe = /^[=+@-]/.test(significant) || /^[\t\r\n]/.test(value);
    const safe = unsafe && !/^-?\d+(?:\.\d+)?$/.test(value) ? `'${value}` : value;
    return `"${safe.replaceAll('"', '""')}"`;
  };
  return [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ].join('\r\n');
}

export function withNidhiDemoCsvWatermark(
  csv: string,
  meta: { mode: string; asOf: string },
): string {
  const watermarkLine = formatCsvRows(
    ['WATERMARK', 'DEMO / NOT FOR FINANCIAL USE', 'MODE', meta.mode, 'AS_OF', meta.asOf],
    [],
  );
  return `${watermarkLine}\r\n${csv}`;
}
