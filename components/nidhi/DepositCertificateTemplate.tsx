'use client';

import type { en } from '@/i18n/en';
import {
  amountInIndianWords,
  computeDepositPeriodBreakdown,
  formatIndianDate,
  formatIndianInr,
} from '@/lib/nidhi/indianFormat';

type DepositCertCopy = typeof en.nidhi;

export interface DepositCertificateJointHolder {
  holderOrder: number;
  isPrimary: boolean;
  memberNumber: string;
  name: string;
}

export interface DepositCertificateInstallment {
  id: string;
  sequence: number;
  dueDate: string;
  expectedAmount: string;
  paidAmount: string;
  unpaidAmount: string;
  status: string;
  daysPastDue: number;
  lateFeeAccrued: string;
}

export interface DepositCertificateData {
  kind: 'FD' | 'RD' | string;
  status: string;
  accountNumber: string;
  serialNumber: string;
  versionNo: number;
  reprintCount: number;
  amendedFromSerial?: string | null;
  amendmentReason?: string | null;
  issuedAt?: string | null;
  renderedBytesChecksum?: string | null;
  isSandbox?: boolean;
  companyName: string;
  companyCin?: string | null;
  companyAddress?: string | null;
  branchName?: string | null;
  branchCode?: string | null;
  branchAddress?: string | null;
  branchPhone?: string | null;
  productName: string;
  productCode: string;
  versionCode: string;
  memberName: string;
  memberNumber: string;
  customerCode: string;
  memberAddress?: string | null;
  memberDateOfBirth?: string | null;
  isMinor?: boolean;
  jointHolders?: DepositCertificateJointHolder[];
  contractedAmount: string;
  postedPrincipal: string;
  scheduledTotal: string;
  annualRate: string;
  tenureMonths: number;
  openedOn: string;
  maturityDate: string;
  maturityPayoutDate?: string | null;
  calculation: string;
  payoutFrequency: string;
  maturityInstruction?: string | null;
  maturityValue: string;
  nominationRef?: string | null;
  nomineeName?: string | null;
  nomineeRelationship?: string | null;
  nomineeSharePct?: string | null;
  makerName?: string | null;
  checkerName?: string | null;
  paidInstallmentCount?: number;
  totalInstallmentCount?: number;
  installments?: DepositCertificateInstallment[];
}

function humanizeCalculation(calc: string, dc: DepositCertCopy['depositCertificate']): string {
  switch (calc) {
    case 'COMPOUND_QUARTERLY_ACTUAL_365':
      return dc.compoundQuarterlyNote;
    case 'SIMPLE_EQUAL_MONTHS':
      return dc.simpleInterestNote;
    case 'SIMPLE_ACTUAL_365':
      return dc.actual365Note;
    default:
      return calc.replace(/_/g, ' ');
  }
}

function humanizePayoutFrequency(freq: string, dc: DepositCertCopy['depositCertificate']): string {
  switch (freq) {
    case 'MONTHLY':
      return dc.monthlyPayoutNote;
    case 'QUARTERLY':
      return dc.quarterlyPayoutNote;
    case 'ANNUAL':
    case 'YEARLY':
      return dc.annualPayoutNote;
    case 'MATURITY':
      return dc.maturityPayoutNote;
    default:
      return freq.replace(/_/g, ' ');
  }
}

function humanizeMaturityInstruction(
  instruction: string | null | undefined,
  dc: DepositCertCopy['depositCertificate'],
): string {
  if (!instruction) return dc.payoutBankLabel;
  if (instruction === 'PAYOUT_TO_BANK') return dc.payoutBankLabel;
  if (instruction.includes('RENEW')) return dc.renewLabel;
  return instruction.replace(/_/g, ' ');
}

function DepositEmblemSvg({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="24" cy="24" r="21" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="24" cy="24" r="16.5" stroke="currentColor" strokeWidth="0.9" strokeDasharray="2 2" />
      <polygon
        points="24,8 37.86,32 10.14,32"
        stroke="currentColor"
        strokeWidth="1.5"
        fill="none"
      />
      <polygon
        points="24,40 10.14,16 37.86,16"
        stroke="currentColor"
        strokeWidth="1.5"
        fill="none"
      />
      <circle cx="24" cy="24" r="4" fill="currentColor" opacity="0.22" />
    </svg>
  );
}

export default function DepositCertificateTemplate({
  data,
  copy,
}: {
  data: DepositCertificateData;
  copy: DepositCertCopy;
}) {
  const dc = copy.depositCertificate;
  const isFd = data.kind === 'FD';
  const period = computeDepositPeriodBreakdown(data.tenureMonths, data.openedOn, data.maturityDate);
  const amountFormatted = formatIndianInr(data.contractedAmount);
  const amountWords = amountInIndianWords(data.contractedAmount);
  const maturityFormatted = formatIndianInr(data.maturityValue);
  const maturityWords = amountInIndianWords(data.maturityValue);
  const scheduledFormatted = formatIndianInr(data.scheduledTotal);
  const postedFormatted = formatIndianInr(data.postedPrincipal);
  const isPeriodicPayout = data.payoutFrequency !== 'MATURITY';

  const jointDisplay = (data.jointHolders ?? [])
    .filter((jh) => jh.memberNumber !== data.memberNumber)
    .map((jh) => `${jh.name} (${jh.memberNumber})`);

  const holderLines = [`1. ${data.memberName} (${data.memberNumber})`];
  jointDisplay.forEach((line, idx) => {
    holderLines.push(`${idx + 2}. ${line}`);
  });

  const repayableText = jointDisplay.length > 0
    ? `${data.memberName} & ${jointDisplay.join(', ')}`
    : dc.selfLabel;

  const branchDisplay = [data.branchName, data.branchCode ? `(${data.branchCode})` : null]
    .filter(Boolean)
    .join(' ') || '—';

  const calcLabel = humanizeCalculation(data.calculation, dc);
  const payoutLabel = humanizePayoutFrequency(data.payoutFrequency, dc);
  const instructionLabel = humanizeMaturityInstruction(data.maturityInstruction, dc);
  const checksumShort = data.renderedBytesChecksum
    ? `${data.renderedBytesChecksum.slice(0, 12)}…`
    : '—';

  return (
    <article
      className="dep-cert"
      aria-label={`${isFd ? dc.fdHeading : dc.rdHeading} ${data.serialNumber}`}
    >
      {data.isSandbox !== false && (
        <div className="dep-cert__sandbox" role="note">
          {dc.sandboxWatermark}
        </div>
      )}

      <div className="dep-cert__outer">
        {/* Top Header Band — matches formal Indian bank deposit certificate */}
        <header className="dep-cert__header">
          <div className="dep-cert__brand">
            <DepositEmblemSvg className="dep-cert__emblem" />
            <div className="dep-cert__brand-text">
              <p className="dep-cert__company">{data.companyName}</p>
              {data.companyCin && (
                <p className="dep-cert__company-meta">
                  {copy.shareCertificate.cinLabel}: {data.companyCin}
                </p>
              )}
              {(data.companyAddress || data.branchAddress) && (
                <p className="dep-cert__company-meta">
                  {data.companyAddress || data.branchAddress}
                </p>
              )}
            </div>
          </div>

          <div className="dep-cert__header-right">
            <div className="dep-cert__serial-row">
              <span className="dep-cert__tiny-label">{dc.serialLabel}</span>
              <strong className="dep-cert__serial-value">{data.serialNumber}</strong>
            </div>
            <div className="dep-cert__branch-row">
              <span className="dep-cert__tiny-label">{dc.branchLabel}</span>
              <span className="dep-cert__branch-value">{branchDisplay}</span>
            </div>
            {data.branchPhone && (
              <span className="dep-cert__branch-phone">{data.branchPhone}</span>
            )}
          </div>
        </header>

        {/* Main body grid with vertical non-transferable margin strip */}
        <div className="dep-cert__body-shell">
          <div className="dep-cert__vertical-strip" aria-hidden="true">
            <span>{dc.notTransferable}</span>
          </div>

          <div className="dep-cert__body">
            {/* Scheme / Document Title & Receipt Ref (Ref #8) */}
            <div className="dep-cert__scheme-band">
              <h2 className="dep-cert__title">
                {isFd ? dc.fdHeading : dc.rdHeading}
              </h2>
              <div className="dep-cert__scheme-meta">
                <span>
                  {data.productName} ({data.productCode}:{data.versionCode})
                </span>
                <span className="dep-cert__account-pill">
                  {data.accountNumber}
                </span>
              </div>
            </div>

            {/* (1) Received from */}
            <div className="dep-cert__row dep-cert__row--received">
              <span className="dep-cert__field-label">{dc.receivedFromLabel}</span>
              <div className="dep-cert__received-content">
                {holderLines.map((line) => (
                  <strong key={line} className="dep-cert__holder-name">{line}</strong>
                ))}
                <span className="dep-cert__holder-sub">
                  {data.customerCode}
                  {data.memberAddress ? ` · ${data.memberAddress}` : ''}
                </span>
              </div>
            </div>

            {/* (2) Sum of Rs. + Amount in Words */}
            <div className="dep-cert__row dep-cert__row--amount">
              <span className="dep-cert__field-label">
                {isFd ? dc.sumOfLabel : dc.monthlyInstalmentLabel}
              </span>
              <div className="dep-cert__amount-box">
                <strong className="dep-cert__amount-num">{amountFormatted}</strong>
                <span className="dep-cert__amount-words">
                  ( {amountWords || '—'} )
                </span>
                {!isFd && (
                  <span className="dep-cert__rd-contract-total">
                    {dc.totalContractedLabel}: <strong>{scheduledFormatted}</strong>
                  </span>
                )}
              </div>
            </div>

            {/* Core 7-column schedule table (Ref #3, #4, #5, #6 + L.F. + Nature + Nomination) */}
            <div className="dep-cert__table-wrap">
              <table className="dep-cert__table">
                <thead>
                  <tr>
                    <th>{dc.ledgerFolioLabel}</th>
                    <th>{dc.natureReceiptLabel}</th>
                    <th>{dc.issueDateLabel}</th>
                    <th>{dc.periodLabel}</th>
                    <th>{dc.interestRateLabel}</th>
                    <th>{dc.maturityDateLabel}</th>
                    <th>{dc.nominationRegLabel}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="dep-cert__cell-center">
                      <span className="dep-cert__mono">{data.memberNumber}</span>
                    </td>
                    <td>
                      <div className="dep-cert__cell-stack">
                        <strong className="dep-cert__mono">{data.accountNumber}</strong>
                        <span className="dep-cert__cell-sub">
                          {data.kind} · {dc.wefLabel} {formatIndianDate(data.openedOn)}
                        </span>
                      </div>
                    </td>
                    <td className="dep-cert__cell-center dep-cert__mono">
                      {formatIndianDate(data.openedOn)}
                    </td>
                    <td className="dep-cert__cell-period">
                      <div><span>{dc.daysLabel}:</span> <strong>{period.days}</strong></div>
                      <div><span>{dc.monthsLabel}:</span> <strong>{period.months}</strong></div>
                      <div><span>{dc.yearsLabel}:</span> <strong>{period.years}</strong></div>
                    </td>
                    <td className="dep-cert__cell-center">
                      <strong className="dep-cert__rate">{data.annualRate}%</strong>
                      <span className="dep-cert__cell-sub">{dc.perAnnumSuffix}</span>
                    </td>
                    <td className="dep-cert__cell-center dep-cert__mono">
                      {formatIndianDate(data.maturityDate)}
                    </td>
                    <td>
                      <div className="dep-cert__cell-stack">
                        <strong className="dep-cert__mono">
                          {data.nominationRef || '—'}
                        </strong>
                        {data.nomineeName && (
                          <span className="dep-cert__cell-sub">
                            {data.nomineeName}
                            {data.nomineeRelationship ? ` (${data.nomineeRelationship})` : ''}
                            {data.nomineeSharePct ? ` · ${data.nomineeSharePct}%` : ''}
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* (7) Repayable to + Minor DOB */}
            <div className="dep-cert__repayable-grid">
              <div className="dep-cert__repayable-cell">
                <span className="dep-cert__field-label">{dc.repayableToLabel}</span>
                <div className="dep-cert__repayable-value">
                  <strong>{repayableText}</strong>
                  <span className="dep-cert__cell-sub">{instructionLabel}</span>
                </div>
              </div>
              <div className="dep-cert__repayable-cell dep-cert__repayable-cell--minor">
                <span className="dep-cert__field-label">{dc.minorDobLabel}</span>
                <strong className="dep-cert__mono">
                  {data.isMinor && data.memberDateOfBirth
                    ? formatIndianDate(data.memberDateOfBirth)
                    : '—'}
                </strong>
              </div>
            </div>

            {/* (9) Maturity Value Rs. + Words */}
            <div className="dep-cert__row dep-cert__row--maturity">
              <span className="dep-cert__field-label">
                {isFd ? dc.maturityValueLabel : dc.expectedMaturityLabel}
              </span>
              <div className="dep-cert__amount-box">
                <strong className="dep-cert__amount-num dep-cert__amount-num--maturity">
                  {maturityFormatted}
                </strong>
                <span className="dep-cert__amount-words">
                  ( {maturityWords || '—'} )
                </span>
                {isFd && isPeriodicPayout && (
                  <span className="dep-cert__cell-sub">
                    {dc.principalOnMaturityNote}
                  </span>
                )}
              </div>
            </div>

            {/* Watermark background emblem */}
            <div className="dep-cert__bg-emblem" aria-hidden="true">
              <DepositEmblemSvg />
            </div>

            {/* (12) Terms & Conditions + (11) Authorised Signatories */}
            <div className="dep-cert__bottom-grid">
              <div className="dep-cert__terms">
                <p className="dep-cert__terms-head">
                  {calcLabel} · {payoutLabel}
                </p>
                <p>{dc.tdsClause}</p>
                <p>{dc.prematureClause}</p>
                <p>{dc.dischargeClause}</p>
              </div>

              <div className="dep-cert__signatories">
                <div className="dep-cert__signbox">
                  <div className="dep-cert__sign-line" />
                  <strong className="dep-cert__sign-name">
                    {data.makerName || dc.electronicRecordLabel}
                  </strong>
                  <span className="dep-cert__sign-label">{dc.issuedByLabel}</span>
                </div>
                <div className="dep-cert__signbox">
                  <div className="dep-cert__sign-line" />
                  <strong className="dep-cert__sign-name">
                    {data.checkerName || dc.electronicRecordLabel}
                  </strong>
                  <span className="dep-cert__sign-label">{dc.authorisedSignatoryLabel}</span>
                </div>
                <div className="dep-cert__seal-box">
                  <span className="dep-cert__seal-ring">{dc.companySealLabel}</span>
                  <span className="dep-cert__sign-label">{dc.electronicRecordLabel}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer metadata strip */}
        <footer className="dep-cert__footer">
          <span>
            {dc.versionLabel} v{data.versionNo} · {dc.reprintLabel} #{data.reprintCount}
            {data.amendedFromSerial ? ` · ${dc.amendedFromLabel}: ${data.amendedFromSerial}` : ''}
          </span>
          <span className="dep-cert__mono">{checksumShort}</span>
          {data.issuedAt && (
            <span>{formatIndianDate(data.issuedAt)}</span>
          )}
        </footer>
      </div>

      {/* RD Instalment Passbook Ledger (only for RD) */}
      {!isFd && (data.installments?.length ?? 0) > 0 && (
        <section className="dep-cert__passbook" aria-label={dc.rdPassbookHeading}>
          <header className="dep-cert__passbook-head">
            <h3>{dc.rdPassbookHeading}</h3>
            <div className="dep-cert__passbook-summary">
              <span>
                {dc.rdProgressSummary}: <strong>{data.paidInstallmentCount ?? 0} / {data.totalInstallmentCount ?? data.installments!.length}</strong>
              </span>
              <span>
                {copy.customerPostedPrincipalLabel}: <strong>{postedFormatted} / {scheduledFormatted}</strong>
              </span>
            </div>
          </header>

          <div className="dep-cert__passbook-scroll">
            <table className="dep-cert__passbook-table">
              <thead>
                <tr>
                  <th>{dc.rdInstalmentCol}</th>
                  <th>{dc.rdDueDateCol}</th>
                  <th className="dep-cert__num">{dc.rdExpectedCol}</th>
                  <th className="dep-cert__num">{dc.rdPaidCol}</th>
                  <th className="dep-cert__num">{dc.rdUnpaidCol}</th>
                  <th className="dep-cert__num">{dc.rdLateFeeCol}</th>
                  <th>{dc.rdStatusCol}</th>
                </tr>
              </thead>
              <tbody>
                {data.installments!.map((inst) => (
                  <tr key={inst.id}>
                    <td>{inst.sequence}</td>
                    <td className="dep-cert__mono">{formatIndianDate(inst.dueDate)}</td>
                    <td className="dep-cert__num">{formatIndianInr(inst.expectedAmount)}</td>
                    <td className="dep-cert__num">{formatIndianInr(inst.paidAmount)}</td>
                    <td className="dep-cert__num">{formatIndianInr(inst.unpaidAmount)}</td>
                    <td className="dep-cert__num">{formatIndianInr(inst.lateFeeAccrued)}</td>
                    <td>
                      <span className={`dep-cert__status dep-cert__status--${inst.status.toLowerCase()}`}>
                        {inst.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </article>
  );
}
