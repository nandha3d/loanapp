# Compliance UI/UX implementation specification

Retain the existing NidhiCore theme and WP28 business-first forms. Compliance officers need a comprehensible rule library, not an engineer console. Keep ordinary staff on their normal workflow; do not add mandatory compliance detours. Existing six tabs remain navigable with responsive grouping or nested sections; avoid duplicate headings and horizontal-only hidden actions. Six locale translations (EN, TA, HI, TE, KN, ML), keyboard focus, accessible labels, status text in addition to color, drawer scroll containment and mobile cards at 320/390 px. Technical identifiers behind expandable audit details.

## Screen S29-01 — Regulatory library

```text
Regulatory Library                           [Sources] [Review queue]
Nidhi Rules, 2014 (as amended)   As of [date]    Review status: Draft/Reviewed
[Search citation or business name] [Version] [Applicability] [Status]
Source / notification     Effective date      Archive       Review
2014 principal            ...                 View PDF      Pending/Reviewed
2022 amendment            ...                 View PDF      ...
2024 amendment            ...                 View PDF      ...
[Open selected document] [Compare editions]
```

Archive viewer shows issuer, notification, page, date, verified digest, original URL and retrieval status. If missing, show unavailable with actionable review task. Do not show placeholder domains as clickable official sources. Curator upload/verify is privileged and separate from company's daily operations.

## S29-02 — Company applicability

Company identity, incorporation date, actual declaration/Gazette evidence, status of NDH-4 and commencement, legacy cohort, audited inputs, reviewed exceptions and pending items. Dates displayed in localized format and scope clearly shown. Select existing verified records; upload evidence; submit for independent review. Synthetic training status labelled prominently. Do not automatically activate from a green checklist.

## S29-03 — Policy versions and compare

```text
Company policies    [Create revision]   [Compare]
Active version        Legal bundle             Effective       Status
Company limits V3     Reviewed bundle B...     date range      Approved
Choose versions: [V2] [V3]
Changed: company maximum deposit liability     old -> new
Unchanged: statutory Rule 11 ceiling           same applicable revision
Changed: regulatory clause                       source and effect date
[Inspect evidence] [View historical original] [Submit / Approve / Return / Reject]
```

Default comparison shows changed clauses and parameters, toggle unchanged. Separate company/product policies from legal revisions. Same categories across versions is expected if applicable law has not changed; no artificial differences. Drawers show actual configured clauses and conditions, not ALL_RULE_IDS. Pending future policy cannot silently affect today's request. Checker reviews diff, evidence, applicability and professional status before approval.

## S29-04 — Transaction-specific compliance

```text
Approve deposit limits / business reference     Synthetic demo
Requested by ... / Stage ... / as-of date ... / Policy and source ...
Applicable checks (4 groups / actual leaf checks)   Review required
Deposit capacity         FAIL      Expected <= ₹... | Observed ₹...
Rule 14 reserve          PASS      Required ₹... | Eligible ₹...
Company eligibility     REVIEW     Missing declaration evidence
Deposit rate ceiling    PASS      Selected 8%; approved limit ...
[Show calculations] [View official clause] [Resolve missing fact]
Not applicable (collapsed; reasons)   Advanced audit (collapsed)
[Return for correction] [Reject] [Approve if all required conditions satisfied]
```

Display actual leaf outcomes, calculation, source, reviewed facts/evidence, business date vs evaluatedAt, source freshness and maker/checker/executor history. Never generate a result from overall ALLOW. A missing legacy checker displays unknown/record not available; distinguish auto evaluation from approval. Link real subject name/reference, document, transaction and accounting event; show unavailable if missing. Exact filter and export scope match authorization; safe CSV quoting and formula-injection mitigation.

## S29-05 — Statutory snapshot

Show capital, audited NOF, actual total liabilities, remaining capacity, reference date, eligible reserve and shortfall, count, statutory report status. For each show values, basis and source. Missing data = 'Not calculated — missing ...', not zero masquerading as legal clearance. Show warning codes only under advanced details. Click corrective workflow (submit audited inputs, verify working calendar, review bank instruments etc.). No arbitrary green state from entered placeholder inputs.

## S29-06 — Embedded application and checker inbox

Keep normal FD, RD, share, loan, KYC, settlement fields only. Inline check cards: passed, blocked, missing evidence, review required, stale, not applicable. Show business explanation and next step. Uploads auto-compute digests; reviewers inspect actual file. Re-evaluate when input changes, prevent stale approval, show returned reason and revision history. Approved account opening is not funded; settlement remains explicit authorized step. For blocked operations do not give clickable bypass. The existing unified inbox remains primary checker workspace.

## S29-07 — Historical source repair view

Display “Legacy synthetic record — original reference preserved; not legal evidence” with original (plain text, non-clickable if invalid), corrected reviewed source when available, annotation author/date and exact current status. Digest of synthetic fixture must be labelled synthetic, not signed original. Do not replace unknown old approval identity. Show new simulation records separately.

## UX acceptance

Browser tests must show a current rule vs historical version comparison, invalid original link and repaired archive link, pending source state, clause-specific deposit/loan results, human review and safe rejection, and role restrictions. Test 320/390/1024/1440/1920 widths, keyboard escape/return focus, loading/error/empty states, copy IDs only in advanced area. Use actual rendered screenshots tied to commit and exact assertion; no visual mock passed as application evidence.
