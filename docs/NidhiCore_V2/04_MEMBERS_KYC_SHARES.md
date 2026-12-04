# 04 — Member CIF, KYC, equity shares and nominees

**Depends on:** 02–03. **Output:** unified member profile and statutory share register.

## Implementation

1. Extend `Customer` (existing tenant, branch, customerCode, phone, PAN, Aadhaar/KYC fields). Reuse `lib/imports/customers.ts`, customer API and KYC review only after scope/authorization review. Use permanent CIF/customer ID as identity, mobile as indexed search key. Normalize phone; do not force global phone uniqueness, use verified ownership history, dedup candidates and approved merge. Never merge on phone alone. Assign separate unique member number per legal entity, capture original legacy IDs. Member profile may have multiple branch-linked accounts but access remains branch/role-scoped; cross-branch lookup requires explicit permission and masked results.
2. Add `MemberProfile` with membership status (draft, verification pending, approved, suspended, exit requested, exited, rejected), join date, membership application and approval evidence, shareholding reference, age/eligibility, joint membership order, introducer record. Member approval and KYC approval are distinct. `MemberNominee` or account-specific nominee records support documented relationships, shares, effective dates and changes; no automatic payout to an unverified nominee. Minor/guardian workflow must be separately approved, no minor membership. Prevent body corporate/trust membership.
3. Create secure KYC records and document store: legal basis, proof type, verified metadata, identity/address evidence, source, consent where applicable, expiry and review dates. PAN validation; approved alternative ID proofs; Aadhaar masked in UI, exports and logs. Audit existing raw `aadharNumber`, photo and provider payload fields for lawful storage; avoid unnecessary duplication, do not enable unauthorized Aadhaar OTP/biometric use. Use provider credentials for this entity, signed webhook verification and retention policy. Implement contact/bank change verification and maker-checker, account holder name and IFSC validation. Disable provider-dependent functions until credentials/legal approval; do not simulate verification as success.
4. Create `ShareApplication`, `ShareAllotment`, `ShareTransaction`, `ShareCertificate` and optional `DividendBatch`/items. Store share class (permitted equity only), nominal value, count, paid amount, allotment date, resolution, certificate/distinctive numbers or approved demat references, historical balances. Share money received is pending allotment until actual approved issuance; apply accounting in 03. No share issuance service fee. Generate certificate/acknowledgment using approved legal template, not an invented official document. Confirm dematerialization/Companies Act applicability and statutory register format with CS.
5. Validate rule 7 minimum at deposit opening: normally ten shares or ₹100 equivalent for FD holder, at least one ₹10 equity share for RD/savings holder, subject to signed legacy exceptions; do not require arbitrary ₹500. For loan eligibility use signed member/share policy. Record shareholding snapshot when opening loan/deposit. Transfers aggregate across the lifetime of each active obligation; max permitted transfer per Rule 8(4) and retain required minimum. Member exit blocked while obligations or balances unresolved; distinguish transfer, death transmission, and any permitted capital reduction; no arbitrary share redemption/cash-out. Dividend ≤25% FY subject to board/CS approval, record date, eligibility and TDS; keep outside initial demo if not approved.
6. Web/mobile member list, profile summary with authorized account balances, KYC queue, membership approval, share issue register, certificate/download and transfer history. Use existing layouts/forms and six locales. Financial actions are staff-authorized, not public self-signup. Search by CIF/member/phone/name with scoped pagination, masking and audit of sensitive views.

## APIs (proposed; conform to v1 envelope)

`GET/POST /api/v1/nidhi/members`, `GET /members/{id}`, `POST /members/{id}/submit`, `/approve`, `/contact-change`, `/nominees`; `GET/POST /shares/applications`, `POST /shares/{id}/allot`, `/transfer-request`, `/approve`; explicit actor permissions. Use existing approval service if it can enforce immutable intent and maker/checker. No generic PATCH for membership or balances.

## Acceptance scenarios

- Same phone for two family members returns scoped candidates; changing phone preserves CIF and all accounts; same PAN candidate reviewed without silent merge.
- Invalid/non-member cannot open deposit/loan, correct eligible member can. Minor rejected as member; guardian-deposit case remains gated until signed policy.
- Share subscription and allotment post exactly once; certificate number unique under concurrency; no share issuance fee; active-obligation transfer limits and cumulative transfer tested, including attempted exit.
- Bank changes require independent approval, old payout destination remains frozen in approved batches; document links expire and cross-branch access fails. KYC data absent from debug logs.

## Gate

Client-approved member/share schema, forms and KYC method; membership and share reconciliation passes. Deposit and lending features remain disabled until policy and later phases pass.
