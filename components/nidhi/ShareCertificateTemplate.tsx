'use client';

import type { en } from '@/i18n/en';

type Copy = typeof en.nidhi;

export interface ShareCertificateViewModel {
  id: string;
  allotmentId?: string;
  serialNumber: string;
  distinctiveFrom: number;
  distinctiveTo: number;
  shareCount: number;
  templateVersion: string;
  artifactHash: string;
  verificationRef: string;
  status: string;
  issuedAt: string;
  allotmentDate?: string | null;
  certificateNo?: string | null;
  memberNumber: string;
  memberName: string;
  customerCode: string;
  shareClass: string;
  nominalValue: string;
  paidAmount: string;
  companyName: string;
  companyCin: string | null;
  companyAddress: string | null;
  issuedByName?: string | null;
  checkerName?: string | null;
  isSandbox?: boolean;
}

export default function ShareCertificateTemplate({
  certificate,
  copy,
  branchName,
  language,
  downloadHref,
  onPrint,
}: {
  certificate: ShareCertificateViewModel;
  copy: Copy;
  branchName: string;
  language: string;
  downloadHref: string;
  onPrint?: () => void;
}) {
  const sc = copy.shareCertificate;
  const inr = (amount: string) =>
    new Intl.NumberFormat(language, { style: 'currency', currency: 'INR' }).format(Number(amount || 0));

  const handlePrint = () => {
    if (onPrint) {
      onPrint();
      return;
    }
    window.print();
  };

  return (
    <article className="share-certificate-sheet" aria-label={`${copy.customerCertificateLabel} ${certificate.serialNumber}`}>
      <div className="share-certificate-toolbar no-print">
        <span className={certificate.status === 'ACTIVE' ? 'badge badge-approved' : 'badge badge-pending'}>
          {certificate.status}
        </span>
        <div className="workspace-row-actions">
          <button type="button" className="btn btn-primary btn-sm" onClick={handlePrint}>
            {copy.uiPrint}
          </button>
          <a className="btn btn-secondary btn-sm" href={downloadHref}>
            {copy.memberOnboarding.download}
          </a>
        </div>
      </div>

      <div className="share-certificate-frame">
        {certificate.isSandbox !== false && (
          <div className="share-certificate-watermark" aria-label={sc.sandboxWatermark}>
            {sc.sandboxWatermark}
          </div>
        )}

        <header className="share-certificate-header">
          <p className="share-certificate-company">{certificate.companyName}</p>
          {certificate.companyCin && (
            <p className="share-certificate-meta">
              {sc.cinLabel}: {certificate.companyCin}
            </p>
          )}
          {certificate.companyAddress && (
            <p className="share-certificate-meta">
              {sc.registeredOfficeLabel}: {certificate.companyAddress}
            </p>
          )}
          <h2 className="share-certificate-title">{sc.certificateHeading}</h2>
          <p className="share-certificate-subtitle">{sc.statutorySubheading}</p>
        </header>

        <dl className="workspace-kv-list share-certificate-grid">
          <div>
            <dt>{sc.certificateNumberLabel}</dt>
            <dd><strong>{certificate.serialNumber}</strong></dd>
          </div>
          <div>
            <dt>{sc.folioNumberLabel}</dt>
            <dd><strong>{certificate.memberNumber}</strong></dd>
          </div>
          <div>
            <dt>{sc.memberNameLabel}</dt>
            <dd>{certificate.memberName} ({certificate.customerCode})</dd>
          </div>
          <div>
            <dt>{sc.shareClassLabel}</dt>
            <dd>{certificate.shareClass}</dd>
          </div>
          <div>
            <dt>{copy.customerShareCountLabel}</dt>
            <dd><strong>{certificate.shareCount}</strong></dd>
          </div>
          <div>
            <dt>{sc.distinctiveNumbersLabel}</dt>
            <dd>
              {certificate.distinctiveFrom} – {certificate.distinctiveTo}
            </dd>
          </div>
          <div>
            <dt>{sc.faceValuePerShareLabel}</dt>
            <dd>{inr(certificate.nominalValue)}</dd>
          </div>
          <div>
            <dt>{sc.paidUpValueLabel}</dt>
            <dd><strong>{inr(certificate.paidAmount)}</strong></dd>
          </div>
          <div>
            <dt>{sc.issueDateLabel}</dt>
            <dd>{certificate.issuedAt}</dd>
          </div>
          <div>
            <dt>{sc.verificationRefLabel}</dt>
            <dd><code>{certificate.verificationRef}</code></dd>
          </div>
          <div>
            <dt>{copy.branch}</dt>
            <dd>{branchName}</dd>
          </div>
          <div>
            <dt>{copy.statusLabel}</dt>
            <dd>{certificate.status}</dd>
          </div>
        </dl>

        <div className="share-certificate-signatories">
          <div className="share-certificate-signbox">
            <span className="share-certificate-signlabel">{sc.checkerAuthorizationLabel}</span>
            <strong>{certificate.checkerName ?? sc.pendingPhysicalSignLabel}</strong>
          </div>
          <div className="share-certificate-signbox">
            <span className="share-certificate-signlabel">{sc.issuedByAuthorityLabel}</span>
            <strong>{certificate.issuedByName ?? sc.pendingPhysicalSignLabel}</strong>
          </div>
          <div className="share-certificate-signbox">
            <span className="share-certificate-signlabel">{sc.companySealLabel}</span>
            <strong>{sc.sandboxSealNotice}</strong>
          </div>
        </div>

        <details className="member-terms-details no-print">
          <summary>{copy.nomineeWorkspace.auditDetailsToggle}</summary>
          <dl className="workspace-kv-list">
            <div>
              <dt>{copy.fileChecksum}</dt>
              <dd><code>{certificate.artifactHash}</code></dd>
            </div>
            <div>
              <dt>{copy.versionLabel}</dt>
              <dd>{certificate.templateVersion}</dd>
            </div>
            {certificate.allotmentDate && (
              <div>
                <dt>{sc.allotmentDateLabel}</dt>
                <dd>{certificate.allotmentDate}</dd>
              </div>
            )}
          </dl>
        </details>
      </div>
    </article>
  );
}
