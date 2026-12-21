'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { DataTable, EmptyState, InlineNotice, StatusBadge, type DataColumn } from '@/components/nidhi/ui';
import EvidenceUploader, { type UploadedWorkflowArtifact } from '@/components/nidhi/workflow/EvidenceUploader';
import { NIDHI_CUSTOMER_PHASE1_API_PATH, NIDHI_CUSTOMER_WORKFLOWS_API_PATH } from '@/lib/nidhi/edition';
import type { Phase1DirectorInput, Phase1EvidenceLink } from '@/lib/nidhi/phase1Setup';
import type { Phase1Copy, Phase1OverviewData, Phase1PostFn } from './phase1Types';

const LEGAL_PURPOSES: Phase1EvidenceLink['purpose'][] = [
  'INCORPORATION_CERTIFICATE',
  'MOA_AOA',
  'REGISTERED_OFFICE',
  'BOARD_AUTHORITY',
  'DECLARATION_NDH4',
];

export default function Phase1Section01Legal({
  copy,
  activeBranchId,
  data,
  busy,
  activeScreen,
  onSelectScreen,
  postPhase1,
}: {
  copy: Phase1Copy;
  activeBranchId: string;
  data: Phase1OverviewData;
  busy: boolean;
  activeScreen: string;
  onSelectScreen: (screen: string) => void;
  postPhase1: Phase1PostFn;
}) {
  const { actor, legalRevisions, legacyProfile, businessDate } = data;
  const approvedRev = legalRevisions.find((r) => r.status === 'APPROVED') ?? null;
  const submittedRev = legalRevisions.find((r) => r.status === 'SUBMITTED') ?? null;
  const draftRev = legalRevisions.find((r) => r.status === 'DRAFT' && r.makerId === actor.userId) ?? null;
  const returnedRev = legalRevisions.find((r) => r.status === 'RETURNED') ?? null;
  const seedRev = draftRev ?? returnedRev ?? approvedRev ?? legalRevisions[0] ?? null;

  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4>(1);
  const [editingRevId, setEditingRevId] = useState<string | null>(draftRev?.id ?? null);
  const [legalName, setLegalName] = useState(
    seedRev?.legalName ?? (legacyProfile?.legalName as string | undefined) ?? data.tenant.name,
  );
  const [registrationType, setRegistrationType] = useState<'CIN' | 'REG_NO'>(
    (seedRev?.registrationType as 'CIN' | 'REG_NO' | undefined) ?? 'CIN',
  );
  const [registrationNumber, setRegistrationNumber] = useState(
    seedRev?.registrationNumber ?? (legacyProfile?.registrationNumber as string | undefined) ?? '',
  );
  const [incorporationDate, setIncorporationDate] = useState(seedRev?.incorporationDate ?? '');
  const [registeredAddress, setRegisteredAddress] = useState(
    seedRev?.registeredAddress ?? (legacyProfile?.address as string | undefined) ?? '',
  );
  const [registeredState, setRegisteredState] = useState(seedRev?.registeredState ?? '');
  const [registeredDistrict, setRegisteredDistrict] = useState(seedRev?.registeredDistrict ?? '');
  const [registeredPin, setRegisteredPin] = useState(seedRev?.registeredPin ?? '');
  const [fiscalYearStartMonth, setFiscalYearStartMonth] = useState(
    seedRev?.fiscalYearStartMonth ?? (Number(legacyProfile?.fiscalYearStartMonth) || 4),
  );
  const [timezone, setTimezone] = useState(
    seedRev?.timezone ?? (legacyProfile?.timezone as string | undefined) ?? 'Asia/Kolkata',
  );
  const [supportEmail, setSupportEmail] = useState(
    seedRev?.supportEmail ?? (legacyProfile?.supportEmail as string | undefined) ?? '',
  );
  const [supportPhone, setSupportPhone] = useState(
    seedRev?.supportPhone ?? (legacyProfile?.supportPhone as string | undefined) ?? '',
  );
  const [directors, setDirectors] = useState<Phase1DirectorInput[]>(() =>
    Array.isArray(seedRev?.directorsJson) ? (seedRev.directorsJson as Phase1DirectorInput[]) : [],
  );
  const [dirName, setDirName] = useState('');
  const [dirRole, setDirRole] = useState<Phase1DirectorInput['role']>('DIRECTOR');
  const [dirRef, setDirRef] = useState('');
  const [dirDate, setDirDate] = useState('');

  const [evidenceLinks, setEvidenceLinks] = useState<Phase1EvidenceLink[]>(() =>
    Array.isArray(seedRev?.evidenceLinksJson) ? (seedRev.evidenceLinksJson as Phase1EvidenceLink[]) : [],
  );
  const [uploadPurpose, setUploadPurpose] = useState<Phase1EvidenceLink['purpose']>('INCORPORATION_CERTIFICATE');
  const [uploadedArtifacts, setUploadedArtifacts] = useState<UploadedWorkflowArtifact[]>([]);

  const [reviewNotes, setReviewNotes] = useState('');
  const [auditExportJson, setAuditExportJson] = useState<string | null>(null);

  const canEditDraft = !actor.isReadOnlyViewer && (actor.canMake || actor.isAdmin);

  const missingDocPurposes = useMemo(
    () =>
      (['INCORPORATION_CERTIFICATE', 'MOA_AOA', 'REGISTERED_OFFICE', 'BOARD_AUTHORITY'] as const).filter(
        (p) => !evidenceLinks.some((l) => l.purpose === p),
      ),
    [evidenceLinks],
  );

  function addDirector() {
    if (!dirName.trim() || !dirRef.trim() || !dirDate) return;
    setDirectors((prev) => [
      ...prev,
      { fullName: dirName.trim(), role: dirRole, dinOrRef: dirRef.trim(), appointedOn: dirDate },
    ]);
    setDirName('');
    setDirRef('');
    setDirDate('');
  }

  function buildDraftPayload() {
    return {
      command: 'saveLegalIdentityDraft',
      revisionId: editingRevId,
      legalName,
      registrationType,
      registrationNumber,
      incorporationDate: incorporationDate || businessDate,
      registeredAddress,
      registeredState,
      registeredDistrict,
      registeredPin,
      fiscalYearStartMonth: Number(fiscalYearStartMonth),
      timezone,
      supportEmail: supportEmail || null,
      supportPhone: supportPhone || null,
      directors,
      evidenceLinks,
      effectiveFrom: businessDate,
    };
  }

  function handleSaveDraft(e?: FormEvent) {
    e?.preventDefault();
    void postPhase1(buildDraftPayload(), (resData) => {
      const saved = resData as { id?: string } | null;
      if (saved?.id) setEditingRevId(saved.id);
    });
  }

  async function handleSubmitRevision() {
    if (editingRevId) {
      await postPhase1(buildDraftPayload());
      await postPhase1({
        command: 'submitLegalIdentityRevision',
        revisionId: editingRevId,
        businessDateIso: businessDate,
      });
      return;
    }
    await postPhase1(buildDraftPayload(), (resData) => {
      const saved = resData as { id?: string } | null;
      if (saved?.id) {
        setEditingRevId(saved.id);
        void postPhase1({
          command: 'submitLegalIdentityRevision',
          revisionId: saved.id,
          businessDateIso: businessDate,
        });
      }
    });
  }

  async function handleExportAudit() {
    const res = await fetch(`${NIDHI_CUSTOMER_PHASE1_API_PATH}?action=exportLegalAudit`, {
      headers: { 'x-branch-id': activeBranchId },
    });
    const json = await res.json().catch(() => null);
    if (res.ok && json?.data) {
      setAuditExportJson(JSON.stringify(json.data, null, 2));
    }
  }

  const historyColumns: DataColumn<Phase1OverviewData['legalRevisions'][number]>[] = [
    { key: 'rev', label: copy.ph1RevisionCol, render: (r) => <strong>Rev {r.revisionNumber}</strong> },
    {
      key: 'status',
      label: copy.statusLabel,
      render: (r) => <StatusBadge status={r.status} label={r.status} />,
    },
    { key: 'name', label: copy.legalEntityNameLabel, render: (r) => r.legalName },
    { key: 'reg', label: copy.customerRegNumberLabel, render: (r) => <code>{r.registrationNumberNormalized}</code> },
    { key: 'inc', label: copy.wp29IncorpDateLabel, render: (r) => r.incorporationDate },
    { key: 'reason', label: copy.remarksLabel, render: (r) => r.returnReason || r.reviewNotes || '-' },
  ];

  const diffRows = useMemo(() => {
    if (!submittedRev) return [];
    const fields: Array<[string, string, string]> = [
      [copy.legalEntityNameLabel, approvedRev?.legalName ?? '-', submittedRev.legalName],
      [copy.customerRegNumberLabel, approvedRev?.registrationNumberNormalized ?? '-', submittedRev.registrationNumberNormalized],
      [copy.wp29IncorpDateLabel, approvedRev?.incorporationDate ?? '-', submittedRev.incorporationDate],
      [copy.customerAddressLabel, approvedRev ? `${approvedRev.registeredAddress}, ${approvedRev.registeredPin}` : '-', `${submittedRev.registeredAddress}, ${submittedRev.registeredPin}`],
      [copy.customerTimezoneLabel, approvedRev?.timezone ?? '-', submittedRev.timezone],
      [copy.customerFiscalStartMonth, String(approvedRev?.fiscalYearStartMonth ?? '-'), String(submittedRev.fiscalYearStartMonth)],
    ];
    return fields;
  }, [approvedRev, submittedRev, copy]);

  const showWizard = activeScreen !== 'P1-S03';
  const showReview = activeScreen === 'P1-S03' || Boolean(submittedRev);

  return (
    <div className="workspace-stack" data-testid="phase1-section-01">
      <div className="ph1-subnav">
        <button
          type="button"
          className={`btn btn-sm ${showWizard ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => onSelectScreen('P1-S02')}
        >
          <span className="sr-only">P1-S02 </span>
          {copy.ph1LegalWizardTitle}
        </button>
        <button
          type="button"
          className={`btn btn-sm ${activeScreen === 'P1-S03' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => onSelectScreen('P1-S03')}
        >
          <span className="sr-only">P1-S03 </span>
          {copy.ph1IdentityReviewTitle}
        </button>
      </div>

      {returnedRev && (
        <InlineNotice
          tone="warning"
          message={`${copy.ph1ReturnedNotice} (Rev ${returnedRev.revisionNumber}): ${returnedRev.returnReason || '-'}`}
        />
      )}

      {showWizard && (
        <section className="card workspace-panel" data-testid="screen-p1-s02">
          <div className="card-header">
            <div>
              <h2>{copy.ph1LegalWizardTitle}</h2>
              <p className="workspace-cell-secondary">{copy.ph1LegalWizardSubtitle}</p>
            </div>
            <div className="workspace-row-actions">
              <StatusBadge
                status={editingRevId ? 'DRAFT' : approvedRev ? 'APPROVED' : 'PENDING'}
                label={editingRevId ? copy.ph1DraftBadge : approvedRev ? `Rev ${approvedRev.revisionNumber}` : copy.ph1NotStartedBadge}
              />
            </div>
          </div>

          <div className="ph1-stepper" role="tablist" aria-label={copy.ph1LegalWizardTitle}>
            {[
              { id: 1 as const, label: copy.ph1StepReg },
              { id: 2 as const, label: copy.ph1StepOffice },
              { id: 3 as const, label: copy.ph1StepDirectorsDocs },
              { id: 4 as const, label: copy.ph1StepReviewSubmit },
            ].map((s) => (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={wizardStep === s.id}
                className={`ph1-step-pill ${wizardStep === s.id ? 'is-active' : ''}`}
                onClick={() => setWizardStep(s.id)}
              >
                <span>{s.label}</span>
              </button>
            ))}
          </div>

          {!canEditDraft ? (
            <InlineNotice tone="info" message={copy.ph1ReadOnlySectionNotice} />
          ) : (
            <form className="workspace-stack" onSubmit={handleSaveDraft}>
              {wizardStep === 1 && (
                <div className="workspace-form-grid">
                  <label className="workspace-field workspace-field--full">
                    <span>{copy.legalEntityNameLabel}</span>
                    <input name="legalName" className="form-control" value={legalName} onChange={(e) => setLegalName(e.target.value)} required />
                  </label>
                  <label className="workspace-field">
                    <span>{copy.ph1RegTypeLabel}</span>
                    <select className="form-control" value={registrationType} onChange={(e) => setRegistrationType(e.target.value as 'CIN' | 'REG_NO')}>
                      <option value="CIN">CIN</option>
                      <option value="REG_NO">REG_NO</option>
                    </select>
                  </label>
                  <label className="workspace-field">
                    <span>{copy.customerRegNumberLabel}</span>
                    <input name="registrationNumber" className="form-control" value={registrationNumber} onChange={(e) => setRegistrationNumber(e.target.value)} required placeholder="SYNTH-NIDHI-001 or U65990TN2017PLC123456" />
                  </label>
                  <label className="workspace-field">
                    <span>{copy.wp29IncorpDateLabel}</span>
                    <input name="incorporationDate" type="date" className="form-control" value={incorporationDate} onChange={(e) => setIncorporationDate(e.target.value)} max={businessDate} required />
                  </label>
                </div>
              )}

              {wizardStep === 2 && (
                <div className="workspace-form-grid">
                  <label className="workspace-field workspace-field--full">
                    <span>{copy.customerAddressLabel}</span>
                    <input name="registeredAddress" className="form-control" value={registeredAddress} onChange={(e) => setRegisteredAddress(e.target.value)} required />
                  </label>
                  <label className="workspace-field">
                    <span>{copy.customerStateLabel}</span>
                    <input name="registeredState" className="form-control" value={registeredState} onChange={(e) => setRegisteredState(e.target.value)} required />
                  </label>
                  <label className="workspace-field">
                    <span>{copy.customerDistrictLabel}</span>
                    <input name="registeredDistrict" className="form-control" value={registeredDistrict} onChange={(e) => setRegisteredDistrict(e.target.value)} required />
                  </label>
                  <label className="workspace-field">
                    <span>{copy.ph1PinCodeLabel}</span>
                    <input name="registeredPin" className="form-control" value={registeredPin} onChange={(e) => setRegisteredPin(e.target.value)} required maxLength={6} />
                  </label>
                  <label className="workspace-field">
                    <span>{copy.customerFiscalStartMonth}</span>
                    <select name="fiscalYearStartMonth" className="form-control" value={String(fiscalYearStartMonth)} onChange={(e) => setFiscalYearStartMonth(Number(e.target.value))}>
                      <option value="4">4 (Apr - Mar)</option>
                      <option value="1">1 (Jan - Dec)</option>
                    </select>
                  </label>
                  <label className="workspace-field">
                    <span>{copy.customerTimezoneLabel}</span>
                    <input name="timezone" className="form-control" value={timezone} onChange={(e) => setTimezone(e.target.value)} required />
                  </label>
                  <label className="workspace-field">
                    <span>{copy.emailLabel}</span>
                    <input name="supportEmail" type="email" className="form-control" value={supportEmail} onChange={(e) => setSupportEmail(e.target.value)} />
                  </label>
                  <label className="workspace-field">
                    <span>{copy.phoneLabel}</span>
                    <input name="supportPhone" className="form-control" value={supportPhone} onChange={(e) => setSupportPhone(e.target.value)} />
                  </label>
                </div>
              )}

              {wizardStep === 3 && (
                <div className="workspace-stack">
                  <div className="ph1-subpanel">
                    <h3>{copy.ph1DirectorsTitle}</h3>
                    <div className="workspace-form-grid">
                      <label className="workspace-field">
                        <span>{copy.ph1DirectorNameLabel}</span>
                        <input className="form-control" value={dirName} onChange={(e) => setDirName(e.target.value)} />
                      </label>
                      <label className="workspace-field">
                        <span>{copy.ph1DirectorRoleLabel}</span>
                        <select className="form-control" value={dirRole} onChange={(e) => setDirRole(e.target.value as Phase1DirectorInput['role'])}>
                          <option value="DIRECTOR">Director</option>
                          <option value="MANAGING_DIRECTOR">Managing Director</option>
                          <option value="AUTHORIZED_SIGNATORY">Authorized Signatory</option>
                          <option value="COMPANY_SECRETARY">Company Secretary</option>
                        </select>
                      </label>
                      <label className="workspace-field">
                        <span>{copy.ph1DinOrRefLabel}</span>
                        <input className="form-control" value={dirRef} onChange={(e) => setDirRef(e.target.value)} />
                      </label>
                      <label className="workspace-field">
                        <span>{copy.ph1AppointedOnLabel}</span>
                        <input type="date" className="form-control" value={dirDate} onChange={(e) => setDirDate(e.target.value)} max={businessDate} />
                      </label>
                      <div className="workspace-form-actions">
                        <button type="button" className="btn btn-secondary btn-sm" onClick={addDirector}>
                          {copy.ph1AddDirectorBtn}
                        </button>
                      </div>
                    </div>
                    {directors.length > 0 && (
                      <ul className="ph1-list">
                        {directors.map((d, idx) => (
                          <li key={`${d.dinOrRef}-${idx}`}>
                            <span><strong>{d.fullName}</strong> · {d.role} · <code>{d.dinOrRef}</code> ({d.appointedOn})</span>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => setDirectors((prev) => prev.filter((_, i) => i !== idx))}
                            >
                              {copy.uiClose}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="ph1-subpanel">
                    <h3>{copy.ph1LegalDocumentsTitle}</h3>
                    {missingDocPurposes.length > 0 && (
                      <InlineNotice
                        tone="warning"
                        message={`${copy.ph1MissingEvidenceListLabel}: ${missingDocPurposes.join(', ')}`}
                      />
                    )}
                    <label className="workspace-field">
                      <span>{copy.ph1DocumentPurposeLabel}</span>
                      <select
                        className="form-control"
                        value={uploadPurpose}
                        onChange={(e) => setUploadPurpose(e.target.value as Phase1EvidenceLink['purpose'])}
                      >
                        {LEGAL_PURPOSES.map((p) => (
                          <option key={p} value={p}>{p}</option>
                        ))}
                      </select>
                    </label>
                    <EvidenceUploader
                      copy={copy}
                      activeBranchId={activeBranchId}
                      category="DOCUMENT"
                      subjectRef={`ph1-legal-${uploadPurpose.toLowerCase()}`}
                      disabled={busy}
                      artifacts={uploadedArtifacts}
                      onUploaded={(artifact) => {
                        setUploadedArtifacts((prev) => [...prev, artifact]);
                        setEvidenceLinks((prev) => [
                          ...prev.filter((l) => l.purpose !== uploadPurpose),
                          {
                            purpose: uploadPurpose,
                            label: `${uploadPurpose} (${artifact.mimeType})`,
                            artifactId: artifact.evidenceId,
                            checksumSha256: artifact.checksumSha256,
                          },
                        ]);
                      }}
                    />
                    {evidenceLinks.length > 0 && (
                      <ul className="ph1-list">
                        {evidenceLinks.map((l) => (
                          <li key={`${l.purpose}-${l.artifactId}`}>
                            <span><strong>{l.purpose}</strong> · {l.label}</span>
                            <a
                              href={`${NIDHI_CUSTOMER_WORKFLOWS_API_PATH}?artifactId=${encodeURIComponent(l.artifactId)}&branch=${encodeURIComponent(activeBranchId)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn btn-secondary btn-sm"
                            >
                              {copy.ph1PreviewDocumentBtn}
                            </a>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}

              {wizardStep === 4 && (
                <div className="workspace-stack">
                  <dl className="workspace-kv-list">
                    <div><dt>{copy.legalEntityNameLabel}</dt><dd>{legalName || '-'}</dd></div>
                    <div><dt>{copy.customerRegNumberLabel}</dt><dd><code>{registrationNumber || '-'}</code> ({registrationType})</dd></div>
                    <div><dt>{copy.wp29IncorpDateLabel}</dt><dd>{incorporationDate || '-'}</dd></div>
                    <div><dt>{copy.customerAddressLabel}</dt><dd>{registeredAddress}, {registeredDistrict}, {registeredState} - {registeredPin}</dd></div>
                    <div><dt>{copy.customerTimezoneLabel}</dt><dd>{timezone} · FY Month {fiscalYearStartMonth}</dd></div>
                    <div><dt>{copy.ph1DirectorsTitle}</dt><dd>{directors.length}</dd></div>
                    <div><dt>{copy.ph1LegalDocumentsTitle}</dt><dd>{evidenceLinks.length} linked</dd></div>
                  </dl>
                  {(directors.length === 0 || missingDocPurposes.length > 0) && (
                    <InlineNotice
                      tone="warning"
                      message={`${copy.ph1MissingBeforeSubmitLabel}: ${directors.length === 0 ? copy.ph1DirectorsTitle : ''} ${missingDocPurposes.join(', ')}`}
                    />
                  )}
                </div>
              )}

              <div className="workspace-form-actions">
                {wizardStep > 1 && (
                  <button type="button" className="btn btn-secondary" onClick={() => setWizardStep((wizardStep - 1) as 1 | 2 | 3 | 4)}>
                    {copy.ph1PrevStepBtn}
                  </button>
                )}
                {wizardStep < 4 && (
                  <button type="button" className="btn btn-secondary" onClick={() => setWizardStep((wizardStep + 1) as 1 | 2 | 3 | 4)}>
                    {copy.ph1NextStepBtn}
                  </button>
                )}
                <button type="submit" className="btn btn-secondary" disabled={busy}>
                  {copy.ph1SaveDraftBtn}
                </button>
                {wizardStep === 4 && (
                  <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void handleSubmitRevision()}>
                    {copy.ph1SubmitForReviewBtn}
                  </button>
                )}
              </div>
            </form>
          )}
        </section>
      )}

      {showReview && (
        <section className="card workspace-panel" data-testid="screen-p1-s03">
          <div className="card-header">
            <div>
              <h2>{copy.ph1IdentityReviewTitle}</h2>
              <p className="workspace-cell-secondary">{copy.ph1IdentityReviewSubtitle}</p>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void handleExportAudit()}>
              {copy.ph1ExportAuditBundleBtn}
            </button>
          </div>

          {!submittedRev ? (
            <EmptyState
              icon="fact_check"
              title={copy.ph1NoPendingReviewTitle}
              description={copy.ph1NoPendingLegalDesc}
            />
          ) : (
            <div className="workspace-stack">
              <InlineNotice
                tone="info"
                message={`Rev ${submittedRev.revisionNumber} · ${submittedRev.legalName} (${submittedRev.registrationNumberNormalized})`}
              />
              <div className="nidhi-table-scroll">
                <table className="table">
                  <thead>
                    <tr>
                      <th>{copy.ph1FieldCol}</th>
                      <th>{copy.ph1PreviousApprovedCol}</th>
                      <th>{copy.ph1ProposedValueCol}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {diffRows.map(([field, prev, next]) => (
                      <tr key={field}>
                        <td><strong>{field}</strong></td>
                        <td>{prev}</td>
                        <td>{next}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {Array.isArray(submittedRev.evidenceLinksJson) && (
                <ul className="ph1-list">
                  {(submittedRev.evidenceLinksJson as Phase1EvidenceLink[]).map((l) => (
                    <li key={`${l.purpose}-${l.artifactId}`}>
                      <span><strong>{l.purpose}</strong> · {l.label}</span>
                      <a
                        href={`${NIDHI_CUSTOMER_WORKFLOWS_API_PATH}?artifactId=${encodeURIComponent(l.artifactId)}&branch=${encodeURIComponent(activeBranchId)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-secondary btn-sm"
                      >
                        {copy.ph1PreviewDocumentBtn}
                      </a>
                    </li>
                  ))}
                </ul>
              )}

              {actor.canCheck && submittedRev.makerId !== actor.userId ? (
                <div className="workspace-stack">
                  <label className="workspace-field workspace-field--full">
                    <span>{copy.ph1ReviewNotesLabel}</span>
                    <input
                      className="form-control"
                      value={reviewNotes}
                      onChange={(e) => setReviewNotes(e.target.value)}
                      minLength={5}
                      maxLength={500}
                      placeholder={copy.ph1ReviewNotesPlaceholder}
                    />
                  </label>
                  <div className="workspace-row-actions">
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={busy || reviewNotes.trim().length < 5}
                      onClick={() =>
                        void postPhase1({
                          command: 'reviewLegalIdentityRevision',
                          revisionId: submittedRev.id,
                          expectedRevisionNumber: submittedRev.revisionNumber,
                          action: 'APPROVE',
                          notes: reviewNotes,
                        })
                      }
                    >
                      {copy.approveButton}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      disabled={busy || reviewNotes.trim().length < 5}
                      onClick={() =>
                        void postPhase1({
                          command: 'reviewLegalIdentityRevision',
                          revisionId: submittedRev.id,
                          expectedRevisionNumber: submittedRev.revisionNumber,
                          action: 'RETURN',
                          notes: reviewNotes,
                        })
                      }
                    >
                      {copy.ph1ReturnBtn}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      disabled={busy || reviewNotes.trim().length < 5}
                      onClick={() =>
                        void postPhase1({
                          command: 'reviewLegalIdentityRevision',
                          revisionId: submittedRev.id,
                          expectedRevisionNumber: submittedRev.revisionNumber,
                          action: 'REJECT',
                          notes: reviewNotes,
                        })
                      }
                    >
                      {copy.rejectButton}
                    </button>
                  </div>
                </div>
              ) : (
                <InlineNotice tone="info" message={copy.ph1CheckerRequiredToReviewNotice} />
              )}
            </div>
          )}

          {auditExportJson && (
            <pre className="ph1-audit-pre" aria-label={copy.ph1ExportAuditBundleBtn}>
              {auditExportJson}
            </pre>
          )}
        </section>
      )}

      <section className="card workspace-panel">
        <div className="card-header">
          <h3>{copy.ph1RevisionHistoryTitle}</h3>
        </div>
        <DataTable
          copy={copy}
          rows={legalRevisions}
          columns={historyColumns}
          rowKey={(r) => r.id}
          caption={copy.ph1RevisionHistoryTitle}
          emptyTitle={copy.customerNone}
        />
      </section>
    </div>
  );
}
