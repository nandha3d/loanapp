# Compliance Administration and safe synthetic data correction

## Why current screens persist

At `3898a8db`, `CustomerComplianceClient.tsx` was not redesigned by WP28; it still includes `ruleIds`, free source URL and default repeated-letter evidence hashes in policy and statutory forms. Seed changes create V1/V2 only if absent; existing demo records can still contain old invalid references. Fix both UI and persisted fixture data. Do not require ordinary Maker to visit these forms.

## Policy version screen

Entity from authorized company context (read-only), regime from reviewed catalogue, meaningful version name generated/validated by server, effective dates, reviewed rule selection with actual legal citation, applicability and configuration references. Upload actual reviewed policy document; system computes SHA-256; reviewer opens file and confirms exact revision. Pending/approved/expired/rejected separate; no overlapping effective approved intervals; approval/rejection independent and auditable. Hide raw IDs and hashes under Advanced audit details. No default fake hash, `example.invalid` or guessed MCA URLs. Rule codes are software identifiers, not statutory citations. Link actual approved product/share/loan terms as separate versioned records; do not falsely claim current terms were historical.

## Statutory input screen

Value/period/reference date and evidence source, paid-up equity, NOF, reserve, gross NPA, provision held (actual applicable canonical fields); show unit/currency and data provenance. Prefill only verified known facts, not defaults implying signed approval. Upload signed CA/CS evidence and select authorized review record; distinguish synthetic fixture from real signature. Checker reviews independently with company scope. Snapshot shows actual as-of inputs, missing fields, corrective link, report scope and sign-off state. Unavailable is not zero or compliant. Exact rule formulas and applicability require actual reviewed sources and CA/CS; no new legal assertion in this spec.

## Synthetic database correction runbook

1. Read-only inventory: tenant/app/branch, V0/V1/V2, source register and hash provenance, approval links, statutory records, decisions/events. Confirm actual deployed revision; export encrypted backup with access controls.
2. Classify placeholders and invalid links, missing legacy attribution, pending revisions. Identify existing real training files vs payload digests. Never relabel synthetic CA as real.
3. Validate official legal sources against current official documents and amendments with CA/CS; distinguish fetch success from actual content. No guessed URLs or automated fetch of arbitrary untrusted URL. Archive authorized reviewed reference + digest + retrieval date. Mark unavailable/unverified and block dependent approval if mandatory.
4. Create auditable correction manifest for demo only. Preserve existing approved versions and hashes; attach correction/provenance record or propose replacement version via approved effective-date strategy, no silent rewriting or overlap. For pending fixtures, use authorized revision/replacement and preserve old record. Legacy expired policies stay historical and visibly unverified if appropriate.
5. Actual synthetic training documents generated and stored as bytes, digest calculated, linked and labelled. Reconcile company facts to canonical seeded member/share/deposit/loan balances, approved reserve inputs and exact policy/date. Provide two demo scenarios: eligible only if real synthetic underlying facts satisfy gates; blocked case with understandable corrective workflow. No threshold bypass or forced PASS. Preserve all existing accounts and transactions; no destructive reset.
6. Dry run isolated clone, before/after ledger and attachment fingerprints, idempotent repeat, review manifest, explicit owner approval for hosted change. Run migrations/seed repair on synthetic tenant only. Verify UI source links, exact deployed commit, actual approved dates and scope. Record evidence and rollback plan. Never put credential secrets in docs.
