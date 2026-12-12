'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { OnboardingCaseView } from '@/lib/nidhi/membership/onboarding';
import { onboardingSteps, type OnboardingStep } from '@/lib/nidhi/membership/onboardingSteps';
import { caseDocumentHref, documentLabel, duplicateLabel, membersHref, stageLabel, type Labels } from './onboardingUi';
import { OnboardingError, useOnboardingAction } from './OnboardingActions';

type Case = OnboardingCaseView;
type Document = Case['documents'][number];
type Send = (command: string, value?: Record<string, unknown>, file?: File) => Promise<boolean>;
type Navigate = (step?: OnboardingStep) => void;

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="workspace-field"><span>{label}</span>{children}</label>;
}

function Definition({ fields }: { fields: [string, ReactNode][] }) {
  return <dl className="workspace-kv-list">{fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || '—'}</dd></div>)}</dl>;
}

function Summary({ value, copy, edit }: { value: Case; copy: Labels; edit?: (step: OnboardingStep) => void }) {
  const m = copy.memberOnboarding;
  const { personal, contact, membership } = value.data;
  const sections: [OnboardingStep, [string, ReactNode][]][] = [
    ['personal', [[copy.fullNameLabel, personal?.name], [copy.customerDobLabel, personal?.birthDate], [m.applicantType, m.individual]]],
    ['contact', [[m.phone, contact?.phone], [m.email, contact?.email], [m.address, [contact?.address, contact?.city, contact?.region, contact?.postalCode].filter(Boolean).join(', ')],
      [m.correspondence, contact?.correspondence]]],
    ['documents', value.documents.map((doc) => [documentLabel(copy, doc.requirement),
      [doc.maskedReference, doc.fileName, doc.expiresOn].filter(Boolean).join(' · ')])],
    ['duplicates', [[m.duplicates, duplicateLabel(copy, value.screening.status)]]],
    ...(value.kind === 'ADMISSION' ? [['membership', [[copy.customerShareTermsTitle, value.policyVersion],
      [m.nomineeReason, membership?.nominationDeclinedReason], [copy.customerNomineesTitle,
        membership?.nominees?.map((nominee) => nominee.name + ' · ' + nominee.sharePct + '%').join(', ')]]] as [OnboardingStep, [string, ReactNode][]]] : []),
  ];
  return <div className="member-summary">
    {sections.map(([step, fields]) => <section key={step}>
      <div className="member-row-heading"><h3>{m[step]}</h3>{edit && <button type="button" className="btn btn-secondary" onClick={() => edit(step)}>{m.editField}</button>}</div>
      {fields.length ? <Definition fields={fields} /> : <p>{m.missing}</p>}
    </section>)}
  </div>;
}

function DocumentUpload({ value, requirement, copy, branch, send, busy }: {
  value: Case; requirement: { key: string; types: readonly string[]; required: boolean }; copy: Labels;
  branch: string; send: Send; busy: boolean;
}) {
  const current = value.documents.find((document) => document.requirement === requirement.key);
  const [type, setType] = useState(current?.type ?? requirement.types[0]);
  const m = copy.memberOnboarding;
  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const proof = form.get('proof');
    if (!(proof instanceof File) || !proof.size) return;
    await send('upload', { requirement: requirement.key, type, reference: String(form.get('reference') ?? ''),
      expiresOn: String(form.get('expiry') ?? '') }, proof);
  }
  return <section className="member-document">
    <div className="member-row-heading">
      <h3>{documentLabel(copy, requirement.key)}</h3>
      <span className="badge badge-pending">{requirement.required ? m.required : m.optional}</span>
    </div>
    {current && <div className="member-file">
      <strong>{current.fileName}</strong>
      <span>{current.maskedReference} · {current.size.toLocaleString()} B · {new Date(current.uploadedAt).toLocaleDateString()} · {current.scanner === 'clamav' ? m.externalScan : m.builtinScan}</span>
      <a href={caseDocumentHref(branch, value.id, value.revision.id, current.id, true)}>{m.download}</a>
    </div>}
    <form className="workspace-form-grid" onSubmit={upload}>
      <Field label={m.docType}><select className="form-control" value={type} onChange={(event) => setType(event.target.value)}>
        {requirement.types.map((option) => <option value={option} key={option}>{documentLabel(copy, option)}</option>)}
      </select></Field>
      {!['ADDRESS_PROOF', 'NOMINEE_PROOF'].includes(type) && <Field label={m.docRef}>
        <input className="form-control" name="reference" placeholder={current?.maskedReference ?? (type === 'PAN' ? 'ABCDE1234F' : undefined)}
          required maxLength={type === 'AADHAAR_LAST4' ? 4 : 40} pattern={type === 'PAN' ? '[A-Za-z]{5}[0-9]{4}[A-Za-z]' :
            type === 'AADHAAR_LAST4' ? '[0-9]{4}' : undefined} autoComplete="off" />
      </Field>}
      {type === 'PASSPORT' && <Field label={m.expiry}><input className="form-control" name="expiry" type="date" required /></Field>}
      <Field label={requirement.key === 'nominee' ? copy.customerNomineeProofLabel : m.attach}>
        <input aria-label={m.attach + ' ' + documentLabel(copy, requirement.key)} className="form-control" name="proof" type="file"
          accept="application/pdf,image/png,image/jpeg" required />
      </Field>
      <div className="workspace-form-actions"><button type="submit" className="btn btn-secondary" disabled={busy}>{current ? m.replace : m.attach}</button></div>
    </form>
  </section>;
}

function Fields({ value, step, copy, scope, introducer, send, busy, navigate }: {
  value: Case; step: OnboardingStep; copy: Labels; scope: string; introducer?: string;
  send: Send; busy: boolean; navigate: Navigate;
}) {
  const m = copy.memberOnboarding;
  const { personal, contact, membership } = value.data;
  const [dirty, setDirty] = useState(false);
  const [nominees, setNominees] = useState(() => (membership?.nominees ?? []).map((nominee, index) => ({ ...nominee, key: index })));
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const field = (key: string) => String(form.get(key) ?? '');
    let saved = false;
    if (step === 'personal') saved = await send('savePersonal', { value: { name: field('name'), birthDate: field('birthDate'), applicantType: 'individual' } });
    if (step === 'contact') saved = await send('saveContact', { value: {
      phone: field('phone'), email: field('email'), address: field('address'), city: field('city'), region: field('region'),
      postalCode: field('postalCode'), correspondence: field('correspondence'),
    } });
    if (step === 'membership') saved = await send('saveMembership', { value: {
      acknowledgedTermsId: form.has('terms') ? value.policy?.termsId : undefined,
      nominees: nominees.map(({ name, birthDate, relation, sharePct, guardian }) => ({ name, birthDate, relation, sharePct, guardian })),
      nominationDeclinedReason: nominees.length ? undefined : field('nomineeReason'), introducerId: introducer ?? membership?.introducerId,
    } });
    if (!saved) return;
    setDirty(false);
    if (event.nativeEvent instanceof SubmitEvent && event.nativeEvent.submitter?.getAttribute('value') === 'continue') {
      if (step === 'membership' && nominees.length && !value.documents.some((doc) => doc.requirement === 'nominee')) return;
      navigate(step === 'personal' ? 'contact' : step === 'contact' ? 'documents' : 'submit');
    }
  }
  return <form onSubmit={save} onChange={() => setDirty(true)} className="workspace-form-grid">
    {step === 'personal' && <>
      <Field label={copy.fullNameLabel}><input name="name" className="form-control" maxLength={120} defaultValue={personal?.name} autoComplete="off" /></Field>
      <Field label={copy.customerDobLabel}><input name="birthDate" type="date" className="form-control" defaultValue={personal?.birthDate} /></Field>
      <Field label={m.applicantType}><select className="form-control" name="applicantType"><option>{m.individual}</option></select></Field>
    </>}
    {step === 'contact' && <>
      <Field label={m.phone}><input name="phone" type="tel" className="form-control" defaultValue={contact?.phone} /></Field>
      <Field label={m.email}><input name="email" type="email" className="form-control" defaultValue={contact?.email} /></Field>
      <Field label={m.address}><input name="address" className="form-control" defaultValue={contact?.address} /></Field>
      <Field label={m.city}><input name="city" className="form-control" defaultValue={contact?.city} /></Field>
      <Field label={m.region}><input name="region" className="form-control" defaultValue={contact?.region} /></Field>
      <Field label={m.postalCode}><input name="postalCode" inputMode="numeric" className="form-control" pattern="[1-9][0-9]{5}" defaultValue={contact?.postalCode} /></Field>
      <Field label={m.correspondence}><input name="correspondence" className="form-control" defaultValue={contact?.correspondence} /></Field>
    </>}
    {step === 'membership' && <>
      {value.kind !== 'ADMISSION' ? <p>{m.manual}</p> : <>
        <div className="workspace-field--full"><Definition fields={[
          [copy.customerDobLabel, personal?.birthDate], [copy.versionLabel, value.policyVersion],
          [copy.customerShareNominalValue, value.policy?.nominalValue],
          [copy.customerMinFdShares, value.policy?.minimumFdShares], [copy.customerMinRdShares, value.policy?.minimumRdShares],
        ]} /></div>
        {(value.policy?.requireIntroducer || introducer || membership?.introducerId) && <Link className="btn btn-secondary"
          href={membersHref(scope, { tab: 'directory', stage: 'approved', introducerFor: value.id })}>{m.introducer}</Link>}
        <label className="member-check"><input name="terms" type="checkbox" defaultChecked={!!value.policy && membership?.acknowledgedTermsId === value.policy.termsId} />{m.terms}</label>
        {value.policy?.nomineeAdultAge && <div className="workspace-field--full member-summary">
          {nominees.map((nominee) => {
            function update(field: 'name' | 'birthDate' | 'sharePct' | 'relation' | 'guardian', value: string) {
              setNominees((rows) => rows.map((row) => row.key === nominee.key ? { ...row, [field]: value } : row));
            }
            return <fieldset key={nominee.key} className="workspace-form-grid member-document">
              <legend>{copy.customerNomineesTitle}</legend>
              <Field label={m.nomineeName}><input className="form-control" value={nominee.name} required onChange={(e) => update('name', e.target.value)} /></Field>
              <Field label={copy.customerDobLabel}><input type="date" className="form-control" value={nominee.birthDate} required onChange={(e) => update('birthDate', e.target.value)} /></Field>
              <Field label={copy.customerRelationshipLabel}><input className="form-control" value={nominee.relation} required onChange={(e) => update('relation', e.target.value.toLowerCase())} /></Field>
              <Field label={copy.customerSharePctLabel}><input type="number" min="0.01" max="100" step="0.01" className="form-control" value={nominee.sharePct} required onChange={(e) => update('sharePct', e.target.value)} /></Field>
              <Field label={m.guardianName}><input className="form-control" value={nominee.guardian ?? ''} onChange={(e) => update('guardian', e.target.value)} /></Field>
              <button type="button" className="btn btn-secondary" onClick={() => { setDirty(true); setNominees((rows) => rows.filter((row) => row.key !== nominee.key)); }}>{m.removeNominee}</button>
            </fieldset>;
          })}
          <button type="button" className="btn btn-secondary" onClick={() => {
            setDirty(true);
            setNominees((rows) => [...rows, { key: Math.max(-1, ...rows.map((row) => row.key)) + 1,
              name: '', birthDate: '', relation: '', sharePct: rows.length ? '' : '100', guardian: '' }]);
          }}>{m.addNominee}</button>
        </div>}
        {value.policy?.allowNominationDeferral && !nominees.length && <Field label={m.nomineeReason}><textarea className="form-control" name="nomineeReason"
          maxLength={300} defaultValue={membership?.nominationDeclinedReason} /></Field>}
      </>}
    </>}
    <div className="workspace-form-actions member-footer">
      <button type="button" className="btn btn-secondary" onClick={() => navigate(onboardingSteps[Math.max(0, onboardingSteps.indexOf(step) - 1)])}>{m.back}</button>
      <button className="btn btn-secondary" type="submit" value="save" disabled={busy}>{m.save}</button>
      <button className="btn btn-primary" type="submit" value="continue" disabled={busy}>{m.continue}</button>
    </div>
  </form>;
}

function DocumentReview({ value, doc, copy, branch, set }: { value: Case; doc: Document; copy: Labels; branch: string;
  set: (checkbox: string, state: boolean) => void;
}) {
  const m = copy.memberOnboarding;
  const [preview, setPreview] = useState(false);
  const [previewFailed, setPreviewFailed] = useState(false);
  const url = caseDocumentHref(branch, value.id, value.revision.id, doc.id);
  return <section className="member-review-split member-document">
    <div className="member-file">
      <h3>{documentLabel(copy, doc.requirement)}</h3>
      <strong>{doc.fileName}</strong>
      <p>{doc.size.toLocaleString()} B · {new Date(doc.uploadedAt).toLocaleDateString()} · {doc.scanner === 'clamav' ? m.externalScan : m.builtinScan}</p>
      <div className="workspace-row-actions">
        <button type="button" className="btn btn-secondary" onClick={() => setPreview(!preview)} aria-expanded={preview}>{m.preview}</button>
        <a className="btn btn-secondary" href={caseDocumentHref(branch, value.id, value.revision.id, doc.id, true)}>{m.download}</a>
      </div>
      {preview && (previewFailed ? <p role="alert">{m.fileError}</p> : doc.mimeType.startsWith('image/') ?
        <Image src={url} alt={doc.fileName} width={900} height={560} unoptimized className="member-evidence-image" onError={() => setPreviewFailed(true)} /> :
        <iframe title={doc.fileName} src={url} className="member-evidence-frame" sandbox="" />)}
    </div>
    <div>
      <Definition fields={[[copy.fullNameLabel, value.data.personal?.name], [copy.customerDobLabel, value.data.personal?.birthDate],
        [m.docType, documentLabel(copy, doc.type)], [m.docRef, doc.maskedReference], ...(doc.expiresOn ? [[m.expiry, doc.expiresOn] as [string, string]] : [])]} />
      <fieldset className="member-checks">
        <legend>{m.manual}</legend>
        {([['person', m.verifyPerson], ...(doc.maskedReference ? [['reference', m.verifyRef]] : []),
          ...(doc.expiresOn ? [['validity', m.verifyExpiry]] : []), ...(doc.requirement === 'address' ? [['address', m.verifyAddress]] : [])])
          .map(([key, label]) => <label key={key} className="member-check"><input type="checkbox" onChange={(event) => set(doc.id + ':' + key, event.target.checked)} />{label}</label>)}
      </fieldset>
    </div>
  </section>;
}

function Checker({ value, copy, branch, send, busy }: { value: Case; copy: Labels; branch: string; send: Send; busy: boolean }) {
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [remarks, setRemarks] = useState('');
  const [affected, setAffected] = useState<OnboardingStep[]>([]);
  const m = copy.memberOnboarding;
  const isKyc = value.stage === 'KYC_REVIEW_REQUIRED';
  const isMembership = value.stage === 'MEMBERSHIP_REVIEW_REQUIRED';
  const isDuplicate = value.stage === 'DUPLICATE_REVIEW_REQUIRED';
  const task = value.workflow;
  const kycDocuments = value.documents.filter((document) => document.requirement !== 'nominee');
  const attestations = kycDocuments.map((doc) => ({
    documentId: doc.id, evidenceId: doc.evidenceId, matchedPerson: !!checks[doc.id + ':person'],
    matchedReference: !!checks[doc.id + ':reference'], checkedValidity: !!checks[doc.id + ':validity'], matchedAddress: !!checks[doc.id + ':address'],
  }));
  const complete = attestations.every((check, index) => {
    const doc = kycDocuments[index];
    return check.matchedPerson && (!doc.maskedReference || check.matchedReference) &&
      (!doc.expiresOn || check.checkedValidity) && (doc.requirement !== 'address' || check.matchedAddress);
  });
  const canAct = !busy && remarks.trim().length >= 8;
  const runKyc = (outcome: string) => send('reviewKyc', { revisionId: value.revision.id, outcome, remarks,
    attestations: outcome === 'verify' ? attestations : [], affected });
  const runMembership = (outcome: string) => send('reviewMembership', { revisionId: value.revision.id,
    workflowId: task?.id, workflowRevision: task?.revision, outcome, remarks });
  return <div className="member-review">
    <h2>{isKyc ? m.manual : isDuplicate ? m.duplicates : m.memberReview}</h2>
    {value.stalePolicy && <p className="workspace-alert workspace-alert--warn">{m.policyBlock}</p>}
    {isKyc && <>
      {value.previous && <div className="member-review-split member-document">
        <div><h3>{copy.uiPrevious}</h3><Definition fields={[
          [copy.fullNameLabel, value.previous.name], [copy.customerDobLabel, value.previous.birthDate], [m.phone, value.previous.phone],
          [m.email, value.previous.email], [m.address, value.previous.address],
        ]} /></div>
        <div><h3>{m.submit}</h3><Definition fields={[
          [copy.fullNameLabel, value.data.personal?.name], [copy.customerDobLabel, value.data.personal?.birthDate],
          [m.phone, value.data.contact?.phone], [m.email, value.data.contact?.email], [m.address, value.data.contact?.address],
        ]} /></div>
      </div>}
      {!value.completeness.documents && <p className="workspace-alert workspace-alert--warn">{m.missing}</p>}
      {kycDocuments.map((doc) => <DocumentReview value={value} doc={doc} branch={branch} copy={copy} key={doc.id}
        set={(name, state) => setChecks((current) => ({ ...current, [name]: state }))} />)}
    </>}
    {isMembership && <><p className="badge badge-pending">{m.kycComplete}</p><Summary value={value} copy={copy} />
      {value.documents.filter((doc) => doc.requirement === 'nominee').map((doc) => <a key={doc.id} href={caseDocumentHref(branch, value.id, value.revision.id, doc.id, true)}>{copy.customerDownloadNomineeProof}</a>)}
    </>}
    {isDuplicate && <p>{m.blocking}</p>}
    <Field label={copy.notesLabel}><textarea className="form-control" value={remarks} maxLength={300}
      onChange={(event) => setRemarks(event.target.value)} aria-describedby="membership-notes-help" /></Field>
    <small id="membership-notes-help">{copy.wp28ReturnReasonRequired}</small>
    {isDuplicate && <ul className="member-records">{value.screening.candidates.map((candidate) => <li key={candidate.id}>
      <div><strong>{candidate.maskedName}</strong><small>{candidate.customerCode} · {candidate.maskedPhone}</small>
        <small>{[...new Set(candidate.reasons.map((reason) => reason.includes('NAME') ? m.matchName : reason.includes('PHONE') ? m.matchContact : m.matchIdentity))].join(' · ')}</small>
      </div><span className="workspace-row-actions">{(['NOT_DUPLICATE', 'REJECT_DUPLICATE'] as const).map((outcome) => <button key={outcome}
        type="button" className="btn btn-secondary" disabled={!canAct}
        onClick={() => void send('resolveDuplicate', { revisionId: value.revision.id, screeningId: value.screening.id,
          candidateId: candidate.id, outcome, remarks })}>{outcome === 'NOT_DUPLICATE' ? m.distinct : m.duplicate}</button>)}</span>
    </li>)}</ul>}
    {isKyc && <fieldset className="member-checks"><legend>{m.affected}</legend>
      {onboardingSteps.slice(0, 5).map((step) => <label key={step} className="member-check">
        <input type="checkbox" checked={affected.includes(step)}
          onChange={(event) => setAffected(event.target.checked ? [...affected, step] : affected.filter((item) => item !== step))} />{m[step]}
      </label>)}
    </fieldset>}
    {!isDuplicate && <div className="member-footer">
      <button type="button" className="btn btn-secondary" disabled={!canAct || (isKyc && !affected.length)} onClick={() => void (isKyc ? runKyc('return') : runMembership('return'))}>{copy.wp28ReturnToMakerBtn}</button>
      <button type="button" className="btn btn-secondary" disabled={!canAct || (isKyc && !affected.length)} onClick={() => void (isKyc ? runKyc('reject') : runMembership('reject'))}>{copy.rejectButton}</button>
      <button type="button" className="btn btn-primary" disabled={!canAct || value.stalePolicy ||
        (isKyc ? !complete || !value.completeness.documents : !task || task.expired || !task.canResume)}
        onClick={() => void (isKyc ? runKyc('verify') : runMembership('admit'))}>{isKyc ? m.verify : m.admit}</button>
    </div>}
  </div>;
}

export default function OnboardingCase({ value, copy, branch, scope, language, requestedStep, review, introducer, access }: {
  value: Case; copy: Labels; branch: string; scope: string; language: string; requestedStep?: string; review: boolean; introducer?: string;
  access: 'maker' | 'checker' | null;
}) {
  const router = useRouter();
  const action = useOnboardingAction(copy, branch);
  const m = copy.memberOnboarding;
  const dates = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' });
  const found = onboardingSteps.find((step) => step === requestedStep);
  const step = found ?? onboardingSteps.find((id) => id !== 'submit' && !value.completeness[id]) ?? 'submit';
  function navigate(next?: OnboardingStep) {
    router.push(membersHref(scope, { view: review ? 'review' : 'case', caseId: value.id, step: next ?? '' }));
  }
  const send: Send = async (command, input, file) => {
    const result = await action.send({ ...(command === 'upload' ? {} : { command }), caseId: value.id, version: value.version, ...input }, file);
    if (result) router.refresh();
    return !!result;
  };
  const reviewed = review && value.reviewer;
  return <>
    <nav className="member-breadcrumb" aria-label={copy.customerNavMembers}>
      <Link href={membersHref(scope, { tab: review ? 'review' : 'cases' })}>{review ? m.reviewQueue : copy.customerNavMembers}</Link>
      <span aria-hidden="true"> / </span><span>{value.reference}</span>
    </nav>
    <header className="workspace-dashboard-heading member-heading">
      <div><h1>{value.data.personal?.name || value.reference}</h1><p>{value.reference}{value.customerRef && ' · ' + value.customerRef} · {copy.versionLabel} {value.revision.number}</p></div>
      <div className="workspace-row-actions"><span className="badge badge-pending">{access === 'maker' ? copy.customerMaker : access === 'checker' ? copy.customerChecker : copy.readOnlySandbox}</span>
        <span className="badge badge-pending">{stageLabel(copy, value.stage)}</span></div>
    </header>
    <OnboardingError message={action.error}>
      <button type="button" className="btn btn-secondary" onClick={() => router.refresh()}>{m.refresh}</button>
    </OnboardingError>
    <div className="member-live" role="status">{action.busy ? m.busy : stageLabel(copy, value.stage)}</div>
    {value.editor && <div className="member-wizard">
      <nav className="card member-rail" aria-label={m.onboarding}>
        {onboardingSteps.map((id) => <button type="button" aria-current={id === step ? 'step' : undefined} key={id} onClick={() => navigate(id)}>
          <span aria-hidden="true">{id !== 'submit' && value.completeness[id] ? '✓' : '○'}</span><span>{m[id]}</span>
          <span className="member-live">{id !== 'submit' && value.completeness[id] ? m.complete : m.incomplete}</span></button>)}
      </nav>
      <section className="card workspace-panel member-step" aria-busy={action.busy}>
        <h2>{m[step]}</h2>
        {!value.policy && !['personal', 'contact'].includes(step) && <p className="workspace-alert workspace-alert--warn">{m.policyBlock}</p>}
        {['personal', 'contact', 'membership'].includes(step) && <Fields key={step + value.revision.id} value={value} step={step}
          copy={copy} scope={scope} introducer={introducer} send={send} busy={action.busy} navigate={navigate} />}
        {step === 'membership' && !!value.data.membership?.nominees?.length &&
          <DocumentUpload key={value.documents.find((doc) => doc.requirement === 'nominee')?.evidenceId ?? 'nominee'}
            value={value} requirement={{ key: 'nominee', types: ['NOMINEE_PROOF'], required: true }}
            copy={copy} branch={branch} send={send} busy={action.busy} />}
        {step === 'documents' && <>
          <p>{m.trainingOnly}</p>
          {value.policy?.documents.map((slot) => <DocumentUpload key={slot.key + ':' + (value.documents.find((doc) => doc.requirement === slot.key)?.evidenceId ?? '')}
            value={value} requirement={slot} copy={copy} branch={branch} send={send} busy={action.busy} />)}
          <div className="member-footer"><button className="btn btn-secondary" type="button" onClick={() => navigate('contact')}>{m.back}</button>
            <button className="btn btn-primary" type="button" disabled={action.busy || !value.completeness.documents}
              onClick={async () => { if (await send('screen')) navigate('duplicates'); }}>{m.continue}</button></div>
        </>}
        {step === 'duplicates' && <>
          <p>{duplicateLabel(copy, value.screening.status)}</p>
          <ul className="member-records">{value.screening.candidates.map((candidate) => <li key={candidate.id}>{candidate.maskedName} · {candidate.customerCode}</li>)}</ul>
          <div className="member-footer"><button className="btn btn-secondary" type="button" onClick={() => navigate('documents')}>{m.back}</button>
            <button className="btn btn-secondary" type="button" disabled={action.busy} onClick={() => void send('screen')}>{m.screen}</button>
            <button className="btn btn-primary" type="button" disabled={action.busy || !value.completeness.duplicates} onClick={() => navigate('membership')}>{m.continue}</button></div>
        </>}
        {step === 'submit' && <>
          <Summary value={value} copy={copy} edit={navigate} />
          {!value.submitReady && <p className="workspace-alert workspace-alert--warn">{!value.completeness.documents ? m.missing : m.invalid}</p>}
          {value.submitReady && <p>{m.waiting}</p>}
          <button type="button" className="btn btn-primary" disabled={action.busy || !value.submitReady}
            onClick={() => void send('submit')}>{copy.wp28SubmitForReviewBtn}</button>
        </>}
      </section>
      <aside className="card workspace-panel member-aside"><h2>{m.status}</h2><Definition fields={[
        [copy.statusLabel, stageLabel(copy, value.stage)], [copy.customerRequestedByLabel, value.owner], [copy.createdAtLabel, dates.format(new Date(value.updatedAt))],
      ]} /></aside>
    </div>}
    {!value.editor && <section className="card workspace-panel member-status">
      {reviewed ? <Checker key={value.revision.id + value.stage} value={value} copy={copy} branch={branch} send={send} busy={action.busy} /> : <>
        <h2>{m.status}</h2>
        <p>{stageLabel(copy, value.stage)}{value.owner && ' · ' + value.owner}</p>
        {value.stage.endsWith('_REVIEW_REQUIRED') && <p>{m.waiting}</p>}
        {value.canReopen && <button className="btn btn-primary" type="button" disabled={action.busy} onClick={async () => { if (await send('reopen')) navigate(); }}>{m.reopen}</button>}
        {value.canPrepare && <button className="btn btn-primary" type="button" disabled={action.busy || value.stalePolicy} onClick={() => void send('prepareMembership')}>{m.prepare}</button>}
        {value.canPrepareNominees && <button type="button" className="btn btn-primary" disabled={action.busy} onClick={() => void send('prepareNominees')}>{copy.customerProposeNomineesBtn}</button>}
        {value.member?.status === 'approved' && <Link className="btn btn-primary" href={membersHref(scope, { view: 'profile', memberId: value.member.id })}>{m.profile}</Link>}
        <details open={value.stage === 'RETURNED'}><summary>{m.submit}</summary><Summary value={value} copy={copy} /></details>
      </>}
    </section>}
    {value.editor && <button type="button" className="btn btn-secondary member-cancel" disabled={action.busy}
      onClick={async () => {
        if (window.confirm(m.cancel) && await send('cancel')) router.push(membersHref(scope, { tab: 'cases' }));
      }}>{m.cancel}</button>}
    {value.timeline.length > 0 && <section className="card workspace-panel member-status">
      <h2>{m.timeline}</h2>
      <ol className="member-records">
        {value.timeline.map((item, index) => <li key={index}>
          <div><strong>{timelineLabel(copy, item.action)}</strong><small>{dates.format(new Date(item.date))}{item.actor && ' · ' + item.actor}</small></div>
          {item.remarks && <p>{item.remarks}</p>}
        </li>)}
      </ol>
    </section>}
  </>;
}

function timelineLabel(copy: Labels, action: string) {
  const m = copy.memberOnboarding;
  const actions: Record<string, string> = {
    STARTED: m.draft, DOCUMENT_UPLOADED: m.attach, DUPLICATE_SCREENED: m.screen, SUBMITTED: copy.wp28StageSubmitted,
    DUPLICATE_RESOLVED: m.cleared, KYC_RETURNED: copy.wp28StageReturned, KYC_REJECTED: copy.wp28StageRejected,
    REOPENED: m.reopen, KYC_VERIFIED: m.kycComplete, MEMBERSHIP_SUBMITTED: m.memberReview,
    MEMBERSHIP_ADMITTED: m.admitted, MEMBERSHIP_RETURNED: copy.wp28StageReturned, MEMBERSHIP_REJECTED: copy.wp28StageRejected,
    CANCELLED: copy.wp28StageCancelled, NOMINEES_SUBMITTED: copy.customerProposeNomineesBtn,
  };
  return actions[action] ?? m.timeline;
}
