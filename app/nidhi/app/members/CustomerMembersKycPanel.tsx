'use client';

import { useState, type FormEvent } from 'react';
import { InlineNotice, StatusBadge } from '@/components/nidhi/ui';
import EvidenceUploader, { type UploadedWorkflowArtifact } from '@/components/nidhi/workflow/EvidenceUploader';
import type { en } from '@/i18n/en';
import { NIDHI_CUSTOMER_MEMBERS_API_PATH } from '@/lib/nidhi/edition';

type KycEvidenceItem = {
  id: string;
  revision: string;
  mimeType: string;
  sizeBytes: number;
  checksumSha256: string;
  createdAt: string;
};

type CandidateCustomer = {
  id: string;
  customerCode: string;
  name: string;
  kycStatus: string;
  panMasked?: string | null;
  aadharMasked?: string | null;
  dateOfBirth?: string | null;
  address?: string | null;
  kycEvidenceCount?: number;
  kycNeedsEvidenceReview?: boolean;
  kycEvidenceItems?: KycEvidenceItem[];
};

type DuplicateCandidate = {
  existingCustomerId: string;
  customerCode: string;
  memberNumber: string | null;
  maskedName: string;
  maskedPhone: string;
  matchType: 'EXACT' | 'FUZZY';
  score: number;
  reasons: string[];
};

export default function CustomerMembersKycPanel({
  copy,
  activeBranchId,
  businessDate,
  reviewerRole,
  busy,
  candidateCustomers,
  sendMemberCommand,
  onContinueMembership,
}: {
  copy: typeof en.nidhi;
  activeBranchId: string;
  businessDate: string;
  reviewerRole: 'maker' | 'checker' | null;
  busy: boolean;
  candidateCustomers: CandidateCustomer[];
  sendMemberCommand: (payload: Record<string, unknown>, onSuccess?: (data: unknown) => void) => Promise<void>;
  onContinueMembership?: (customerId: string) => void;
}) {
  const [dupResult, setDupResult] = useState<{ customerId: string; candidates: DuplicateCandidate[] } | null>(null);
  const [selectedCustId, setSelectedCustId] = useState(candidateCustomers[0]?.id ?? '');
  const [uploadedArtifacts, setUploadedArtifacts] = useState<UploadedWorkflowArtifact[]>([]);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4>(1);
  const [reviewDocType, setReviewDocType] = useState('PAN');

  const selectedCandidate = candidateCustomers.find((c) => c.id === selectedCustId) ?? candidateCustomers[0] ?? null;
  const effectiveEvidenceCount = (selectedCandidate?.kycEvidenceCount ?? 0) + uploadedArtifacts.length;
  const docNeedsExpiry = reviewDocType === 'PASSPORT' || reviewDocType === 'DRIVING_LICENSE';

  function handleCreateCandidate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const pan = String(fd.get('pan') ?? '').trim().toUpperCase();
    const aadharLast4 = String(fd.get('aadharLast4') ?? '').trim();
    const address = String(fd.get('address') ?? '').trim();
    const city = String(fd.get('city') ?? '').trim();
    const state = String(fd.get('state') ?? '').trim();
    const pincode = String(fd.get('pincode') ?? '').trim();
    void sendMemberCommand(
      {
        command: 'createCandidateCustomer',
        name: String(fd.get('name') ?? '').trim(),
        phone: String(fd.get('phone') ?? '').trim(),
        ...(pan ? { pan } : {}),
        ...(aadharLast4 ? { aadharLast4 } : {}),
        dateOfBirth: String(fd.get('dateOfBirth') ?? ''),
        applicantType: String(fd.get('applicantType') ?? 'individual'),
        ...(address ? { address } : {}),
        ...(city ? { city } : {}),
        ...(state ? { state } : {}),
        ...(pincode ? { pincode } : {}),
      },
      (created) => {
        form.reset();
        const createdId = (created as { id?: string } | undefined)?.id;
        if (createdId) {
          setSelectedCustId(createdId);
          setWizardStep(2);
        }
      },
    );
  }

  function handleKycReview(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const expiryDate = String(fd.get('expiryDate') ?? '').trim();
    void sendMemberCommand(
      {
        command: 'reviewMemberKyc',
        customerId: String(fd.get('customerId') ?? ''),
        documentType: String(fd.get('documentType') ?? '').trim(),
        documentNumber: String(fd.get('documentNumber') ?? '').trim(),
        ...(expiryDate ? { expiryDate } : {}),
        status: String(fd.get('status') ?? 'verified'),
        remarks: String(fd.get('remarks') ?? '').trim(),
      },
      () => form.reset(),
    );
  }

  return (
    <div className="workspace-stack">
      <div className="workspace-panel" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <button type="button" className={`btn btn-sm ${wizardStep === 1 ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setWizardStep(1)}>
            1. Candidate &amp; Address
          </button>
          <button type="button" className={`btn btn-sm ${wizardStep === 2 ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setWizardStep(2)}>
            2. Document Upload ({effectiveEvidenceCount})
          </button>
          <button type="button" className={`btn btn-sm ${wizardStep === 3 ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setWizardStep(3)}>
            3. Duplicate Screen
          </button>
          <button type="button" className={`btn btn-sm ${wizardStep === 4 ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setWizardStep(4)}>
            4. Review &amp; Submit
          </button>
        </div>
        <div style={{ display: 'flex', gap: '0.4rem' }}>
          {wizardStep > 1 && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setWizardStep((s) => (s - 1) as 1 | 2 | 3 | 4)}>
              Back
            </button>
          )}
          {wizardStep < 4 && (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setWizardStep((s) => (s + 1) as 1 | 2 | 3 | 4)}>
              Next
            </button>
          )}
        </div>
      </div>

      <div className="workspace-grid-2">
        <section className="card workspace-panel" aria-labelledby="mem-candidate-create-title">
          <div className="card-header">
            <h2 id="mem-candidate-create-title">{copy.customerCreateCandidateBtn}</h2>
          </div>
          {reviewerRole === 'maker' ? (
            <div className="workspace-stack">
              <form className="workspace-form-grid" onSubmit={handleCreateCandidate}>
                <label className="workspace-field">
                  <span>{copy.fullNameLabel}</span>
                  <input name="name" className="form-control" minLength={2} maxLength={120} required />
                </label>
                <label className="workspace-field">
                  <span>{copy.phoneLabel}</span>
                  <input name="phone" className="form-control" pattern="[0-9]{10,15}" required />
                </label>
                <label className="workspace-field">
                  <span>{copy.customerApplicantTypeLabel}</span>
                  <select name="applicantType" className="form-control" defaultValue="individual">
                    <option value="individual">individual</option>
                    <option value="corporate">corporate (blocked)</option>
                  </select>
                </label>
                <label className="workspace-field">
                  <span>{copy.customerDobLabel}</span>
                  <input name="dateOfBirth" type="date" className="form-control" max={businessDate} required />
                </label>
                <label className="workspace-field">
                  <span>PAN</span>
                  <input name="pan" className="form-control" pattern="[A-Za-z]{5}[0-9]{4}[A-Za-z]" maxLength={10} />
                </label>
                <label className="workspace-field">
                  <span>Aadhaar Last 4</span>
                  <input name="aadharLast4" className="form-control" pattern="[0-9]{4}" maxLength={4} />
                </label>
                <label className="workspace-field workspace-field--full">
                  <span>Address</span>
                  <input name="address" className="form-control" maxLength={255} />
                </label>
                <label className="workspace-field">
                  <span>City</span>
                  <input name="city" className="form-control" maxLength={100} />
                </label>
                <label className="workspace-field">
                  <span>State</span>
                  <input name="state" className="form-control" maxLength={100} />
                </label>
                <label className="workspace-field">
                  <span>Pincode</span>
                  <input name="pincode" className="form-control" pattern="[0-9]{6}" maxLength={6} />
                </label>
                <div className="workspace-form-actions">
                  <button type="submit" className="btn btn-primary" disabled={busy}>{copy.customerCreateCandidateBtn}</button>
                </div>
              </form>

              {selectedCandidate && (
                <div className="workspace-panel" style={{ display: 'grid', gap: '0.5rem' }}>
                  <strong>{copy.wp28UploadEvidenceLabel} ({selectedCandidate.name})</strong>
                  <EvidenceUploader
                    copy={copy}
                    activeBranchId={activeBranchId}
                    category="KYC"
                    subjectRef={selectedCandidate.id}
                    disabled={busy}
                    artifacts={uploadedArtifacts}
                    onUploaded={(art) => setUploadedArtifacts((prev) => [...prev, art])}
                  />
                </div>
              )}
            </div>
          ) : (
            <p className="workspace-muted">{copy.customerMakerRequiredNote}</p>
          )}
        </section>

        <section className="card workspace-panel" aria-labelledby="mem-kyc-review-title">
          <div className="card-header">
            <h2 id="mem-kyc-review-title">{copy.kycVerified}</h2>
          </div>
          {candidateCustomers.length === 0 ? (
            <p className="workspace-muted">{copy.customerNoCandidateCustomers}</p>
          ) : reviewerRole === 'checker' ? (
            <div className="workspace-stack">
              {selectedCandidate && (
                <div className="workspace-panel" style={{ display: 'grid', gap: '0.35rem' }}>
                  <div><strong>{selectedCandidate.name}</strong> ({selectedCandidate.customerCode})</div>
                  <div className="workspace-cell-secondary">
                    PAN: {selectedCandidate.panMasked ?? '-'} &middot; Aadhaar: {selectedCandidate.aadharMasked ?? '-'} &middot; DOB: {selectedCandidate.dateOfBirth ?? '-'}
                  </div>
                  {selectedCandidate.address && (
                    <div className="workspace-cell-secondary">{selectedCandidate.address}</div>
                  )}
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                    <StatusBadge
                      status={effectiveEvidenceCount > 0 ? 'APPROVED' : 'PENDING'}
                      label={`${effectiveEvidenceCount} KYC file(s)`}
                    />
                    {(selectedCandidate.kycEvidenceItems ?? []).map((ev) => (
                      <a
                        key={ev.id}
                        href={`${NIDHI_CUSTOMER_MEMBERS_API_PATH}?evidenceCategory=KYC&subjectRef=${encodeURIComponent(selectedCandidate.id)}&revision=${encodeURIComponent(ev.revision)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="btn btn-secondary btn-sm"
                      >
                        {ev.mimeType} ({Math.ceil(ev.sizeBytes / 1024)} KB)
                      </a>
                    ))}
                  </div>
                  {effectiveEvidenceCount === 0 && (
                    <InlineNotice tone="danger" message="Maker must upload KYC supporting document before verification." />
                  )}
                </div>
              )}

              <form className="workspace-form-grid" onSubmit={handleKycReview}>
                <label className="workspace-field">
                  <span>{copy.customerSelectCustomerLabel}</span>
                  <select
                    name="customerId"
                    className="form-control"
                    required
                    value={selectedCustId}
                    onChange={(e) => setSelectedCustId(e.target.value)}
                  >
                    {candidateCustomers.map((c) => (
                      <option key={c.id} value={c.id}>{c.name} ({c.customerCode}) &middot; {c.kycStatus}</option>
                    ))}
                  </select>
                </label>
                <label className="workspace-field">
                  <span>{copy.customerDocTypeLabel}</span>
                  <select
                    name="documentType"
                    className="form-control"
                    value={reviewDocType}
                    onChange={(e) => setReviewDocType(e.target.value)}
                  >
                    <option value="PAN">PAN</option>
                    <option value="AADHAAR">AADHAAR</option>
                    <option value="PASSPORT">PASSPORT</option>
                    <option value="DRIVING_LICENSE">DRIVING_LICENSE</option>
                    <option value="VOTER_ID">VOTER_ID</option>
                  </select>
                </label>
                <label className="workspace-field">
                  <span>{copy.customerDocNumberLabel}</span>
                  <input name="documentNumber" className="form-control" minLength={4} maxLength={40} required />
                </label>
                {docNeedsExpiry && (
                  <label className="workspace-field">
                    <span>Expiry Date</span>
                    <input name="expiryDate" type="date" className="form-control" required />
                  </label>
                )}
                <label className="workspace-field">
                  <span>{copy.statusLabel}</span>
                  <select name="status" className="form-control" defaultValue="verified">
                    <option value="verified">{copy.customerVerifyKycBtn}</option>
                    <option value="returned">{copy.wp28ReturnToMakerBtn}</option>
                    <option value="rejected">{copy.customerRejectKycBtn}</option>
                  </select>
                </label>
                <label className="workspace-field workspace-field--full">
                  <span>{copy.remarksLabel}</span>
                  <input name="remarks" className="form-control" minLength={3} maxLength={300} required />
                </label>
                <div className="workspace-form-actions">
                  <button type="submit" className="btn btn-primary" disabled={busy}>{copy.customerVerifyKycBtn}</button>
                  {selectedCandidate?.kycStatus === 'verified' && !selectedCandidate.kycNeedsEvidenceReview && onContinueMembership && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => onContinueMembership(selectedCandidate.id)}
                    >
                      Continue Membership &rarr;
                    </button>
                  )}
                </div>
              </form>
            </div>
          ) : (
            <div className="workspace-stack">
              <p className="workspace-muted">{copy.customerCheckerRequiredNote}</p>
              {reviewerRole === 'maker' && selectedCandidate && effectiveEvidenceCount > 0 && selectedCandidate.kycStatus !== 'verified' && (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy}
                  onClick={() => void sendMemberCommand({ command: 'submitCandidateForKycReview', customerId: selectedCandidate.id })}
                >
                  {copy.wp28SubmitForReviewBtn}
                </button>
              )}
              {selectedCandidate?.kycStatus === 'verified' && !selectedCandidate.kycNeedsEvidenceReview && onContinueMembership && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => onContinueMembership(selectedCandidate.id)}
                >
                  Continue Membership &rarr;
                </button>
              )}
            </div>
          )}
        </section>
      </div>

      <section className="card workspace-panel" aria-labelledby="mem-dup-screen-title">
        <div className="card-header">
          <h2 id="mem-dup-screen-title">{copy.customerScreenDuplicatesBtn}</h2>
        </div>
        {candidateCustomers.length > 0 && (
          <div className="workspace-inline-form">
            <select className="form-control" value={selectedCustId} onChange={(e) => setSelectedCustId(e.target.value)}>
              {candidateCustomers.map((c) => (
                <option key={c.id} value={c.id}>{c.name} ({c.customerCode})</option>
              ))}
            </select>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busy || !selectedCustId}
              onClick={() =>
                void sendMemberCommand(
                  { command: 'screenMemberDuplicates', customerId: selectedCustId },
                  (val) => setDupResult(val as { customerId: string; candidates: DuplicateCandidate[] }),
                )
              }
            >
              {copy.customerScreenDuplicatesBtn}
            </button>
          </div>
        )}
        {dupResult && (
          <div className="table-container workspace-subtable">
            <table className="table">
              <thead>
                <tr>
                  <th>{copy.customerEntityLabel}</th>
                  <th>{copy.phoneLabel}</th>
                  <th>{copy.statusLabel}</th>
                  <th>{copy.customerActionsLabel}</th>
                </tr>
              </thead>
              <tbody>
                {dupResult.candidates.length === 0 ? (
                  <tr><td colSpan={4}>{copy.customerNone}</td></tr>
                ) : (
                  dupResult.candidates.map((cand) => (
                    <tr key={cand.existingCustomerId}>
                      <td>{cand.maskedName} ({cand.customerCode})</td>
                      <td>{cand.maskedPhone}</td>
                      <td>{cand.matchType} ({cand.score}) &middot; {cand.reasons.join(', ')}</td>
                      <td>
                        {reviewerRole === 'checker' && (
                          <div className="workspace-row-actions">
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              disabled={busy}
                              onClick={() =>
                                void sendMemberCommand({
                                  command: 'resolveMemberDuplicate',
                                  customerId: dupResult.customerId,
                                  candidateId: cand.existingCustomerId,
                                  resolution: 'NOT_DUPLICATE',
                                  reason: 'Verified distinct individuals',
                                })
                              }
                            >
                              NOT_DUPLICATE
                            </button>
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              disabled={busy}
                              onClick={() =>
                                void sendMemberCommand({
                                  command: 'resolveMemberDuplicate',
                                  customerId: dupResult.customerId,
                                  candidateId: cand.existingCustomerId,
                                  resolution: 'REJECT_DUPLICATE',
                                  reason: 'Confirmed duplicate applicant',
                                })
                              }
                            >
                              REJECT_DUPLICATE
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
