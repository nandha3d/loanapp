'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { en } from '@/i18n/en';
import { NIDHI_CUSTOMER_SHARES_API_PATH } from '@/lib/nidhi/edition';

type SharesData = {
  shareTerms: {
    id: string;
    nominalValue: string;
    minimumFdShares: number;
    minimumRdShares: number;
  } | null;
  approvedMembers: { id: string; memberNumber: string; name: string; customerCode: string }[];
  applications: {
    id: string;
    memberNumber: string;
    memberName: string;
    shareClass: string;
    shareCount: number;
    nominalValue: string;
    totalAmount: string;
    funded: boolean;
    allotment: { certificateNo: string; range: string; date: string } | null;
    createdAt: string;
  }[];
  certificates: {
    id: string;
    serialNumber: string;
    range: string;
    shareCount: number;
    status: string;
    issuedAt: string;
  }[];
  transfers: {
    id: string;
    requestKey: string;
    shares: number;
    status: string;
    reason: string;
    createdAt: string;
  }[];
  dividends: {
    id: string;
    fyCode: string;
    resolutionRef: string;
    eligibleShares: number;
    dividendRatePct: string;
    totalGross: string;
    status: string;
    recordDate: string;
  }[];
  exits: {
    id: string;
    requestKey: string;
    exitType: string;
    status: string;
    blockerReason: string | null;
    createdAt: string;
  }[];
};

export default function CustomerSharesClient({
  copy,
  language,
  activeBranchId,
  reviewerRole,
  data,
}: {
  copy: typeof en.nidhi;
  language: string;
  activeBranchId: string;
  reviewerRole: 'maker' | 'checker' | null;
  data: SharesData;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; message: string }>();
  const numbers = new Intl.NumberFormat(language);

  async function requestShares(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fd = new FormData(form);
    setBusy(true);
    setNotice(undefined);
    try {
      const res = await fetch(NIDHI_CUSTOMER_SHARES_API_PATH, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-branch-id': activeBranchId,
        },
        body: JSON.stringify({
          command: 'requestShares',
          memberId: String(fd.get('memberId') ?? ''),
          shareCount: Number(fd.get('shareCount') ?? 0),
          idempotencyKey: String(fd.get('idempotencyKey') ?? '').trim(),
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || copy.readError);
      setNotice({ error: false, message: copy.dividendSaved });
      form.reset();
      router.refresh();
    } catch (err) {
      setNotice({ error: true, message: err instanceof Error ? err.message : copy.readError });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="workspace-stack">
      {notice && (
        <p className={notice.error ? 'workspace-alert workspace-alert--error' : 'workspace-alert workspace-alert--ok'} role="status">
          {notice.message}
        </p>
      )}

      <section className="card workspace-panel" aria-labelledby="customer-request-shares-title">
        <div className="card-header">
          <h2 id="customer-request-shares-title">{copy.customerRequestSharesTitle}</h2>
          {data.shareTerms && (
            <span className="badge badge-pending">
              {copy.customerShareNominalValue}: {data.shareTerms.nominalValue}
            </span>
          )}
        </div>
        {reviewerRole === 'maker' ? (
          data.approvedMembers.length === 0 ? (
            <p className="workspace-muted">{copy.noMembers}</p>
          ) : (
            <form className="workspace-form-grid" onSubmit={(e) => void requestShares(e)}>
              <label className="workspace-field">
                <span>{copy.members}</span>
                <select name="memberId" className="form-control" required defaultValue="">
                  <option value="" disabled>{copy.customerSelectMemberLabel}</option>
                  {data.approvedMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.memberNumber} &middot; {m.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="workspace-field">
                <span>{copy.customerShareCountLabel}</span>
                <input name="shareCount" type="number" min={1} step={1} className="form-control" required />
              </label>
              <label className="workspace-field workspace-field--full">
                <span>{copy.opsRequestRef}</span>
                <input name="idempotencyKey" className="form-control" required minLength={4} maxLength={64} />
              </label>
              <div className="workspace-form-actions">
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {copy.customerRequestSharesBtn}
                </button>
              </div>
            </form>
          )
        ) : (
          <p className="workspace-muted">{copy.customerMakerRequiredNote}</p>
        )}
      </section>

      <section className="card workspace-panel" aria-labelledby="customer-share-applications-title">
        <div className="card-header">
          <h2 id="customer-share-applications-title">{copy.customerShareApplicationsTitle}</h2>
        </div>
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>{copy.memberNumber}</th>
                <th>{copy.customerShareCountLabel}</th>
                <th>{copy.netPayable}</th>
                <th>{copy.statusLabel}</th>
                <th>{copy.customerCertificateLabel}</th>
              </tr>
            </thead>
            <tbody>
              {data.applications.length === 0 ? (
                <tr><td colSpan={5}>{copy.noShareLifecycle}</td></tr>
              ) : data.applications.map((app) => (
                <tr key={app.id}>
                  <td>{app.memberNumber} &middot; {app.memberName}</td>
                  <td>{numbers.format(app.shareCount)}</td>
                  <td>{app.totalAmount}</td>
                  <td>
                    <span className={`badge ${app.allotment ? 'badge-approved' : 'badge-pending'}`}>
                      {app.allotment ? copy.policyApproved : app.funded ? copy.fundingPending : copy.policyPending}
                    </span>
                  </td>
                  <td>{app.allotment ? `${app.allotment.certificateNo} (${app.allotment.range})` : '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="workspace-grid-2">
        <section className="card workspace-panel" aria-labelledby="customer-share-certs-title">
          <div className="card-header">
            <h2 id="customer-share-certs-title">{copy.customerCertificateLabel}</h2>
          </div>
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>{copy.customerCertificateLabel}</th>
                  <th>{copy.customerShareCountLabel}</th>
                  <th>{copy.statusLabel}</th>
                </tr>
              </thead>
              <tbody>
                {data.certificates.length === 0 ? (
                  <tr><td colSpan={3}>{copy.noShareLifecycle}</td></tr>
                ) : data.certificates.map((cert) => (
                  <tr key={cert.id}>
                    <td>{cert.serialNumber} ({cert.range})</td>
                    <td>{numbers.format(cert.shareCount)}</td>
                    <td>{cert.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card workspace-panel" aria-labelledby="customer-dividend-list-title">
          <div className="card-header">
            <h2 id="customer-dividend-list-title">{copy.dividendPayments}</h2>
          </div>
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>{copy.dividendEntitlement}</th>
                  <th>{copy.dividendGross}</th>
                  <th>{copy.statusLabel}</th>
                </tr>
              </thead>
              <tbody>
                {data.dividends.length === 0 ? (
                  <tr><td colSpan={3}>{copy.dividendNoEntitlements}</td></tr>
                ) : data.dividends.map((div) => (
                  <tr key={div.id}>
                    <td>{div.fyCode} &middot; {div.resolutionRef}</td>
                    <td>{div.totalGross}</td>
                    <td>{div.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
