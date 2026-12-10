'use client';

import { useState, type FormEvent } from 'react';
import type { en } from '@/i18n/en';

type CandidateCustomer = {
  id: string;
  customerCode: string;
  name: string;
  kycStatus: string;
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
  businessDate,
  reviewerRole,
  busy,
  candidateCustomers,
  sendMemberCommand,
}: {
  copy: typeof en.nidhi;
  businessDate: string;
  reviewerRole: 'maker' | 'checker' | null;
  busy: boolean;
  candidateCustomers: CandidateCustomer[];
  sendMemberCommand: (payload: Record<string, unknown>, onSuccess?: (data: unknown) => void) => Promise<void>;
}) {
  const [dupResult, setDupResult] = useState<{ customerId: string; candidates: DuplicateCandidate[] } | null>(null);
  const [selectedDupCustId, setSelectedDupCustId] = useState(candidateCustomers[0]?.id ?? '');

  function handleCreateCandidate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const pan = String(fd.get('pan') ?? '').trim();
    const aadharLast4 = String(fd.get('aadharLast4') ?? '').trim();
    void sendMemberCommand(
      {
        command: 'createCandidateCustomer',
        name: String(fd.get('name') ?? '').trim(),
        phone: String(fd.get('phone') ?? '').trim(),
        ...(pan ? { pan } : {}),
        ...(aadharLast4 ? { aadharLast4 } : {}),
        dateOfBirth: String(fd.get('dateOfBirth') ?? ''),
        applicantType: String(fd.get('applicantType') ?? 'individual'),
      },
      () => form.reset(),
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
      <div className="workspace-grid-2">
        <section className="card workspace-panel" aria-labelledby="mem-candidate-create-title">
          <div className="card-header">
            <h2 id="mem-candidate-create-title">{copy.customerCreateCandidateBtn}</h2>
          </div>
          {reviewerRole === 'maker' ? (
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
                <input name="pan" className="form-control" maxLength={16} />
              </label>
              <label className="workspace-field">
                <span>Aadhaar Last 4</span>
                <input name="aadharLast4" className="form-control" pattern="[0-9]{4}" maxLength={4} />
              </label>
              <div className="workspace-form-actions">
                <button type="submit" className="btn btn-primary" disabled={busy}>{copy.customerCreateCandidateBtn}</button>
              </div>
            </form>
          ) : (
            <p className="workspace-muted">{copy.customerMakerRequiredNote}</p>
          )}
        </section>

        <section className="card workspace-panel" aria-labelledby="mem-kyc-review-title">
          <div className="card-header">
            <h2 id="mem-kyc-review-title">{copy.kycVerified}</h2>
          </div>
          {reviewerRole === 'checker' && candidateCustomers.length > 0 ? (
            <form className="workspace-form-grid" onSubmit={handleKycReview}>
              <label className="workspace-field">
                <span>{copy.customerSelectCustomerLabel}</span>
                <select name="customerId" className="form-control" required defaultValue={candidateCustomers[0]?.id ?? ''}>
                  {candidateCustomers.map((c) => (
                    <option key={c.id} value={c.id}>{c.name} ({c.customerCode}) &middot; {c.kycStatus}</option>
                  ))}
                </select>
              </label>
              <label className="workspace-field">
                <span>{copy.customerDocTypeLabel}</span>
                <input name="documentType" className="form-control" defaultValue="PAN_AADHAAR" minLength={2} maxLength={40} required />
              </label>
              <label className="workspace-field">
                <span>{copy.customerDocNumberLabel}</span>
                <input name="documentNumber" className="form-control" minLength={4} maxLength={40} required />
              </label>
              <label className="workspace-field">
                <span>{copy.statusLabel}</span>
                <select name="status" className="form-control" defaultValue="verified">
                  <option value="verified">{copy.customerVerifyKycBtn}</option>
                  <option value="rejected">{copy.customerRejectKycBtn}</option>
                </select>
              </label>
              <label className="workspace-field workspace-field--full">
                <span>{copy.remarksLabel}</span>
                <input name="remarks" className="form-control" minLength={3} maxLength={300} required />
              </label>
              <div className="workspace-form-actions">
                <button type="submit" className="btn btn-primary" disabled={busy}>{copy.customerVerifyKycBtn}</button>
              </div>
            </form>
          ) : (
            <p className="workspace-muted">{copy.customerCheckerRequiredNote}</p>
          )}
        </section>
      </div>

      <section className="card workspace-panel" aria-labelledby="mem-dup-screen-title">
        <div className="card-header">
          <h2 id="mem-dup-screen-title">{copy.customerScreenDuplicatesBtn}</h2>
        </div>
        {candidateCustomers.length > 0 && (
          <div className="workspace-inline-form">
            <select className="form-control" value={selectedDupCustId} onChange={(e) => setSelectedDupCustId(e.target.value)}>
              {candidateCustomers.map((c) => (
                <option key={c.id} value={c.id}>{c.name} ({c.customerCode})</option>
              ))}
            </select>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busy || !selectedDupCustId}
              onClick={() =>
                void sendMemberCommand(
                  { command: 'screenMemberDuplicates', customerId: selectedDupCustId },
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
