# WP26 acceptance assertion review

Reviewed the 136 passing records whose test case cited only a work package report. 123 now point to specific assertions at the WP26 revision. New migrated MySQL tests supply evidence for three more criteria. The remaining 10 still need a direct assertion or witnessed verification. Historical Pass decisions are retained. A linked assertion supports the observation stated below. Additional clauses in the original criterion may require separate evidence.

Tested source revision: `ad16fd86ab37dacd763a9b5fb155f62a9dced688`. CI run: `48762155783`. This review uses the existing run and its source.

## Remaining work-package-only references

- **AUD** · AC-AUD-005-02
- **PLT** · AC-PLT-003-01, AC-PLT-003-02, AC-PLT-006-01, AC-PLT-006-02, AC-PLT-007-02
- **REC** · AC-REC-004-01
- **RPT** · AC-RPT-002-01
- **SAV** · AC-SAV-001-01
- **TEL** · AC-TEL-002-01

## New local evidence

### AC-BNK-002-01

The migrated WP20 suite passed 5/5 on 11 December 2026. The added test rejects a malformed header and a duplicate statement line. Staging the exact file twice returns the original statement and persists one line. [Migrated MySQL assertions](../../../tests/e2e-business/nidhiWp20PayTelBnk.test.ts#L165)

### AC-TEL-001-01

The same WP20 run denied opening for an unauthorized teller and showed one active session after two matching opening calls. It also rejected a posting session lookup before opening. [Teller assertions](../../../tests/e2e-business/nidhiWp20PayTelBnk.test.ts#L193)

### AC-DOC-003-02

The migrated WP22 suite passed 7/7. Rendering the new template version required approval. After approval, re-rendering the previously issued version still returned the same bytes and checksum. [Template version assertions](../../../tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L605)

## Assertion observations

### AC-REG-001-01

Catalogue fixture supplies a citation and evidence digest. The maker cannot self-approve and an independent checker approves the version. [Catalogue assertions](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L478-L486)

### AC-RPT-003-02

Date-scoped Tally manifest reconciles voucher and event counts. Repeating the export returns the original manifest. [Manifest assertions](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiLedger.test.ts#L1656-L1666)

### AC-REG-005-02

A failed activation retains planned status. A successful independent review activates the branch, and a subsequent approved closure returns the branch ID. [Activation assertions](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp16OrgSecMem.test.ts#L170-L187) · [Closure assertion](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp16OrgSecMem.test.ts#L229)

### AC-SAV-001-02

Cheque facility denied. [line 94](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp23SavPort.test.ts#L94)

### AC-SAV-002-02

Uncleared deposit leaves available balance unchanged and blocks excess withdrawal. [line 118](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp23SavPort.test.ts#L118) · [line 121](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp23SavPort.test.ts#L121)

### AC-SAV-003-01

Uncleared funds stay outside available balance and an excess withdrawal fails. [line 118](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp23SavPort.test.ts#L118) · [line 121](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp23SavPort.test.ts#L121)

### AC-SAV-004-01

Interest credit matches the capped-balance example. [line 138](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp23SavPort.test.ts#L138)

### AC-SAV-004-02

Second run returns replayed. [line 139](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp23SavPort.test.ts#L139) · [line 148](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp23SavPort.test.ts#L148)

### AC-SAV-005-01

Freeze persists and blocks the withdrawal. [line 156](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp23SavPort.test.ts#L156) · [line 158](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp23SavPort.test.ts#L158)

### AC-SAV-005-02

Frozen account remains listed and statement export is available. [line 158](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp23SavPort.test.ts#L158) · [line 169](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp23SavPort.test.ts#L169) · [line 218](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp23SavPort.test.ts#L218)

### AC-LON-001-01

Eligibility fixture verifies approved membership and funded FD. [line 1013](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiLedger.test.ts#L1013) · [line 1019](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiLedger.test.ts#L1019)

### AC-LON-003-02

Maker sanction returns HTTP 403. [line 894](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiBrowserApi.test.ts#L894)

### AC-LON-004-02

Bank-confirmed payout requires exact unique clearance. [line 408](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiLedger.test.ts#L408) · [line 410](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiLedger.test.ts#L410) · [line 411](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiLedger.test.ts#L411) · [line 418](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiLedger.test.ts#L418)

### AC-LON-005-01

Approved servicing payment posts a loan repayment event. [line 362](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L362)

### AC-LON-005-02

Approved schedule change preserves paid rows and principal and creates no additional financial event. [line 211](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp19LonCol.test.ts#L211) · [line 218](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp19LonCol.test.ts#L218) · [line 220](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp19LonCol.test.ts#L220)

### AC-LON-006-01

Foreclosure total and repeat quote hash match. [line 84](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiWp19LonCol.test.ts#L84) · [line 85](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiWp19LonCol.test.ts#L85)

### AC-LON-006-02

Foreclosure quote totals match and settlement closes the loan. [line 414](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp19LonCol.test.ts#L414) · [line 442](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp19LonCol.test.ts#L442)

### AC-LON-007-01

Unsettled cheque blocks foreclosure and write-off closure is recorded. [line 416](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp19LonCol.test.ts#L416) · [line 500](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp19LonCol.test.ts#L500)

### AC-LON-007-02

Closure certificate is hashed and custody release has its own approved status. [line 446](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp19LonCol.test.ts#L446) · [line 447](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp19LonCol.test.ts#L447) · [line 458](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp19LonCol.test.ts#L458)

### AC-COL-001-01

Gold schema validates metal and rejects invalid weight. [line 26](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiWp19LonCol.test.ts#L26) · [line 28](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiWp19LonCol.test.ts#L28)

### AC-COL-001-02

Valuation gives 130000 market value and 104000 maximum loanable. [line 50](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiWp19LonCol.test.ts#L50) · [line 51](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiWp19LonCol.test.ts#L51)

### AC-COL-002-01

Property encumbrance is rejected and eligible value is capped. [line 316](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp19LonCol.test.ts#L316) · [line 347](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp19LonCol.test.ts#L347)

### AC-COL-002-02

Encumbrance and duplicate title pledge are rejected. [line 316](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp19LonCol.test.ts#L316) · [line 349](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp19LonCol.test.ts#L349)

### AC-COL-003-01

Intake succeeds and a duplicate barcode is rejected. [line 248](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp19LonCol.test.ts#L248) · [line 251](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp19LonCol.test.ts#L251)

### AC-COL-003-02

Unauthorized verification fails and independently verified collateral enters custody. [line 268](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp19LonCol.test.ts#L268) · [line 274](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp19LonCol.test.ts#L274) · [line 275](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp19LonCol.test.ts#L275)

### AC-COL-004-01

Vault destination and movement history updated. [line 283](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp19LonCol.test.ts#L283) · [line 284](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp19LonCol.test.ts#L284)

### AC-COL-004-02

Inventory discrepancy locks custody and prevents ordinary movement. [line 301](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp19LonCol.test.ts#L301) · [line 303](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp19LonCol.test.ts#L303)

### AC-COL-005-01

New valuation changes the maximum loanable amount and exposes the coverage breach. [line 292](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp19LonCol.test.ts#L292) · [line 293](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp19LonCol.test.ts#L293)

### AC-COL-005-02

Revaluation flags a breach and custody can be put under discrepancy review. [line 292](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp19LonCol.test.ts#L292) · [line 301](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp19LonCol.test.ts#L301)

### AC-COL-006-01

Independently authorized release follows completed foreclosure. [line 442](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp19LonCol.test.ts#L442) · [line 458](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp19LonCol.test.ts#L458)

### AC-COL-006-02

Second release is rejected after a successful release. [line 458](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp19LonCol.test.ts#L458) · [line 460](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp19LonCol.test.ts#L460)

### AC-COL-007-01

Premature disposal blocked and approved disposal proceeds. [line 525](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp19LonCol.test.ts#L525) · [line 553](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp19LonCol.test.ts#L553)

### AC-COL-007-02

Proceeds waterfall reconciles charges interest principal surplus and shortfall. [line 95](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiWp19LonCol.test.ts#L95) · [line 96](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiWp19LonCol.test.ts#L96) · [line 97](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiWp19LonCol.test.ts#L97) · [line 98](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiWp19LonCol.test.ts#L98) · [line 99](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiWp19LonCol.test.ts#L99) · [line 107](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiWp19LonCol.test.ts#L107) · [line 109](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiWp19LonCol.test.ts#L109)

### AC-PAY-001-02

Atomic journal and cash posting replay and immutability. [line 217](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiLedger.test.ts#L217) · [line 229](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiLedger.test.ts#L229) · [line 240](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiLedger.test.ts#L240)

### AC-PAY-002-01

Scoped statement line matched to a journal on confirmed collection. [line 1400](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiBrowserApi.test.ts#L1400)

### AC-PAY-002-02

Concurrent portal initiation creates one request. [line 1342](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiBrowserApi.test.ts#L1342)

### AC-PAY-004-01

Receipt retrieval returns the posted account item. [line 1261](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiBrowserApi.test.ts#L1261)

### AC-PAY-004-02

Reprints counted twice with retained receipt identity. [line 248](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp20PayTelBnk.test.ts#L248) · [line 249](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp20PayTelBnk.test.ts#L249)

### AC-PAY-005-02

Concurrent reversal writes a single compensating ledger effect. [line 249](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiLedger.test.ts#L249) · [line 263](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiLedger.test.ts#L263)

### AC-PAY-006-01

Regulatory hold blocks new deposit posting but permits authorized loan servicing. [line 358](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L358) · [line 359](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L359) · [line 360](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L360) · [line 362](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L362)

### AC-TEL-001-02

Authorized teller opening succeeds. [line 977](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiBrowserApi.test.ts#L977)

### AC-TEL-002-02

Scoped collection retry preserves exact totals. [line 380](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiLedger.test.ts#L380) · [line 396](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiLedger.test.ts#L396)

### AC-TEL-003-01

Pending cash transfer and independent reject/return transitions. [line 173](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp20PayTelBnk.test.ts#L173) · [line 195](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp20PayTelBnk.test.ts#L195) · [line 201](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp20PayTelBnk.test.ts#L201)

### AC-TEL-005-01

Unresolved cash transfer blocks close. [line 178](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp20PayTelBnk.test.ts#L178)

### AC-REG-002-01

Critical exception blocks new regulated posting without side effects. [line 358](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L358) · [line 359](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L359) · [line 360](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L360)

### AC-REG-002-02

Servicing-only status and authorized repayment verified. [line 91](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L91) · [line 362](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L362)

### AC-REG-003-01

Missing source flagged and approved measurement date and digest reproduced. [line 197](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L197) · [line 198](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L198) · [line 233](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L233) · [line 234](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L234)

### AC-REG-005-01

Branch profitability and outside-state permission boundary examples. [line 18](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiWp22RegDocAudPlt.test.ts#L18) · [line 22](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiWp22RegDocAudPlt.test.ts#L22) · [line 26](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiWp22RegDocAudPlt.test.ts#L26)

### AC-REG-006-01

Calendar includes the filed NDH-3 record. [line 489](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L489) · [line 490](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L490)

### AC-REG-006-02

NDH-3 export matches source figures and manual acknowledgment retains both digests. [line 232](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L232) · [line 237](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L237) · [line 238](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L238) · [line 240](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L240) · [line 254](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L254) · [line 255](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L255) · [line 256](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L256)

### AC-REG-007-01

Critical exception records owner date and resolution digest. [line 353](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L353) · [line 354](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L354) · [line 355](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L355) · [line 356](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L356) · [line 375](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L375)

### AC-REG-007-02

Exception holds posting then preserves both opening and closure audit events. [line 358](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L358) · [line 372](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L372) · [line 380](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L380) · [line 386](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L386) · [line 390](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L390) · [line 393](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L393)

### AC-REC-001-01

Classification uses 95 overdue days from schedule fixture. [line 457](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L457)

### AC-REC-002-01

Computed and effective classification validated with a Nidhi-specific fixture. [line 96](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp21RecRpt.test.ts#L96) · [line 97](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp21RecRpt.test.ts#L97)

### AC-REC-002-02

Self-approval denied and separate checker changes effective classification. [line 98](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp21RecRpt.test.ts#L98) · [line 103](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp21RecRpt.test.ts#L103) · [line 108](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp21RecRpt.test.ts#L108)

### AC-REC-003-01

Approved class produces exact target and delta. [line 123](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp21RecRpt.test.ts#L123) · [line 124](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp21RecRpt.test.ts#L124)

### AC-REC-003-02

Repeat provisioning batch returns replayed. [line 122](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp21RecRpt.test.ts#L122) · [line 138](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp21RecRpt.test.ts#L138)

### AC-REC-004-02

Disputed case is frozen. [line 148](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp21RecRpt.test.ts#L148)

### AC-REC-005-01

Approved settlement closes and a replay is denied. [line 159](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp21RecRpt.test.ts#L159) · [line 161](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp21RecRpt.test.ts#L161)

### AC-BNK-001-01

Account value masked after registration. [line 72](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp20PayTelBnk.test.ts#L72)

### AC-BNK-001-02

Maker self-approval denied and independent checker approves. [line 76](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp20PayTelBnk.test.ts#L76) · [line 79](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp20PayTelBnk.test.ts#L79)

### AC-BNK-002-02

Statement staging and release leave financial event count unchanged. [line 2371](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiBrowserApi.test.ts#L2371)

### AC-BNK-003-01

Wrong split amount rejected and exact split maps all attempts. [line 1609](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiLedger.test.ts#L1609) · [line 1617](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiLedger.test.ts#L1617) · [line 1624](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiLedger.test.ts#L1624)

### AC-BNK-003-02

Justified manual match updates line status. [line 128](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp20PayTelBnk.test.ts#L128)

### AC-BNK-004-02

Payout preview approval bank confirmation and return exercised. [line 1485](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiLedger.test.ts#L1485) · [line 1499](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiLedger.test.ts#L1499) · [line 1551](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiLedger.test.ts#L1551)

### AC-BNK-005-01

Reconciliation equation calculates exact balance and detects variance. [line 64](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiWp20PayTelBnk.test.ts#L64) · [line 65](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiWp20PayTelBnk.test.ts#L65) · [line 66](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiWp20PayTelBnk.test.ts#L66) · [line 74](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiWp20PayTelBnk.test.ts#L74) · [line 75](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiWp20PayTelBnk.test.ts#L75)

### AC-BNK-005-02

Independent close remains visible in governance history. [line 156](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp20PayTelBnk.test.ts#L156) · [line 160](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp20PayTelBnk.test.ts#L160)

### AC-DOC-001-01

Rendered document contains reference and mandatory disclosure. [line 538](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L538) · [line 539](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L539)

### AC-DOC-002-02

Other branch cannot retrieve nominee proof. [line 2406](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiBrowserApi.test.ts#L2406)

### AC-DOC-003-01

Template proposal awaits checker approval. [line 136](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L136) · [line 138](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L138)

### AC-DOC-004-02

Sandbox suppresses delivery. [line 569](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L569)

### AC-DOC-005-01

Legal-hold document round-trip and quarantine audit checked. [line 499](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L499) · [line 501](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L501) · [line 519](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L519)

### AC-DOC-005-02

Approved privacy redaction masks selected identity fields. [line 598](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L598) · [line 600](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L600) · [line 601](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L601) · [line 602](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L602)

### AC-RPT-002-02

Restricted statutory export denies unauthorized reviewer. [line 2176](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiBrowserApi.test.ts#L2176)

### AC-RPT-003-01

Trial balance generated from approved journals balances. [line 235](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp15Ledger.test.ts#L235)

### AC-RPT-004-01

Statutory preview flags missing source and approved exports show source and review evidence. [line 197](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L197) · [line 198](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L198) · [line 232](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L232) · [line 234](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L234) · [line 240](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L240)

### AC-RPT-004-02

Unprivileged export and wrong digest rejected before approved figures are exported. [line 200](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L200) · [line 228](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L228) · [line 237](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L237) · [line 238](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L238)

### AC-RPT-005-01

Tracked export masks sensitive fields. [line 178](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp21RecRpt.test.ts#L178)

### AC-RPT-005-02

Tracked export has checksum and remains visible with the audit record. [line 179](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp21RecRpt.test.ts#L179) · [line 185](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp21RecRpt.test.ts#L185)

### AC-PORT-002-02

Cross-member lookup denied and overview contains scoped results. [line 232](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp23SavPort.test.ts#L232) · [line 237](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp23SavPort.test.ts#L237) · [line 247](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp23SavPort.test.ts#L247) · [line 249](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp23SavPort.test.ts#L249)

### AC-PORT-003-02

Sensitive request requires independent staff approval. [line 283](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp23SavPort.test.ts#L283) · [line 284](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp23SavPort.test.ts#L284) · [line 293](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp23SavPort.test.ts#L293)

### AC-PORT-005-01

Own overview lists case and encrypted proof can be retrieved by authorized staff. [line 251](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp23SavPort.test.ts#L251) · [line 302](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp23SavPort.test.ts#L302) · [line 304](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp23SavPort.test.ts#L304)

### AC-PORT-005-02

Separate staff action resolves grievance. [line 310](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp23SavPort.test.ts#L310)

### AC-AUD-001-01

Opening and closure audit records retain actor and case details. [line 386](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L386) · [line 389](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L389) · [line 390](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L390) · [line 392](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L392) · [line 393](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L393)

### AC-AUD-001-02

Nidhi journal mutation is blocked by immutable trigger. [line 240](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiLedger.test.ts#L240)

### AC-AUD-002-01

Access review lists reviewed users and digest. [line 411](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L411) · [line 412](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L412)

### AC-AUD-002-02

Revocation and access-code reissue invalidate issued sessions. [line 263](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp23SavPort.test.ts#L263) · [line 267](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp23SavPort.test.ts#L267)

### AC-AUD-003-01

Encrypted evidence retrieves exact bytes and approved redaction masks identity data. [line 499](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L499) · [line 501](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L501) · [line 600](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L600) · [line 601](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L601) · [line 602](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L602)

### AC-AUD-003-02

Retention and legal-hold eligibility cases. [line 53](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiWp22RegDocAudPlt.test.ts#L53) · [line 55](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiWp22RegDocAudPlt.test.ts#L55) · [line 59](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiWp22RegDocAudPlt.test.ts#L59)

### AC-AUD-004-01

Incident lifecycle records containment then independent resolution. [line 408](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L408) · [line 595](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L595)

### AC-AUD-004-02

Staff invitation API omits delivery credentials. [line 1993](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiBrowserApi.test.ts#L1993)

### AC-AUD-005-01

Audit explorer reports results and export produces manifest checksum. [line 572](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L572) · [line 574](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L574) · [line 575](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp22RegDocAudPlt.test.ts#L575)

### AC-PLT-002-01

Concurrent exact retries produce a single effect. [line 217](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiLedger.test.ts#L217) · [line 229](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiLedger.test.ts#L229)

### AC-PLT-002-02

Concurrent scoped postings preserve exact totals. [line 380](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiLedger.test.ts#L380) · [line 396](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiLedger.test.ts#L396)

### AC-PLT-007-01

Opening dry run rejects imbalance and reports a balanced fixture. [line 65](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiWp22RegDocAudPlt.test.ts#L65) · [line 66](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiWp22RegDocAudPlt.test.ts#L66) · [line 79](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiWp22RegDocAudPlt.test.ts#L79)

### AC-LON-001-02

Unsecured, non-member and prohibited funding examples are rejected by lending rules. [line 65](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiGateE.test.ts#L65) · [line 69](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiGateE.test.ts#L69) · [line 73](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiGateE.test.ts#L73)

### AC-LON-002-01

Gold and property limits produce the expected maximum eligible amounts. [line 28](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiGateE.test.ts#L28) · [line 30](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiGateE.test.ts#L30) · [line 31](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiGateE.test.ts#L31) · [line 49](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiGateE.test.ts#L49)

### AC-LON-003-01

Independent staff sanction succeeds in the scoped workflow. [line 2776](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiBrowserApi.test.ts#L2776)

### AC-LON-004-01

Funded loan reaches active status after maker-checker sanction. [line 2812](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiBrowserApi.test.ts#L2812)

### AC-BNK-004-01

Payout requires verified clearance and rejects wrong amounts without posting. [line 408](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiLedger.test.ts#L408) · [line 410](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiLedger.test.ts#L410) · [line 411](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiLedger.test.ts#L411) · [line 416](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiLedger.test.ts#L416)

### AC-DOC-001-02

FD certificate reprint retains serial and increments the audit count. [line 382](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp18PrdFdRd.test.ts#L382)

### AC-DOC-004-01

Hosted notification sink suppresses live delivery. [line 207](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiHostedDemo.test.ts#L207) · [line 230](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiHostedDemo.test.ts#L230)

### AC-REG-001-02

Missing expired revoked or self-approved policy fails closed. [line 226](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiGateA.test.ts#L226) · [line 227](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiGateA.test.ts#L227) · [line 228](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiGateA.test.ts#L228) · [line 229](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiGateA.test.ts#L229) · [line 230](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiGateA.test.ts#L230)

### AC-REG-003-02

Deposit capacity and reserve requirement match signed-input fixture. [line 61](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiGateH.test.ts#L61) · [line 62](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiGateH.test.ts#L62) · [line 63](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiGateH.test.ts#L63) · [line 64](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiGateH.test.ts#L64)

### AC-REG-004-01

Collateral boundaries and disallowed applicants checked. [line 30](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiGateE.test.ts#L30) · [line 31](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiGateE.test.ts#L31) · [line 49](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiGateE.test.ts#L49) · [line 81](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiGateE.test.ts#L81) · [line 89](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiGateE.test.ts#L89)

### AC-REG-004-02

Missing and stale evidence returns review-required reasons. [line 38](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiGateH.test.ts#L38) · [line 39](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiGateH.test.ts#L39) · [line 40](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiGateH.test.ts#L40)

### AC-RPT-001-01

Dashboard summary distinguishes overdue loan receivables from RD contributions. [line 109](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiGateH.test.ts#L109) · [line 110](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiGateH.test.ts#L110) · [line 111](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiGateH.test.ts#L111)

### AC-RPT-001-02

Missing and stale evidence produces an explicit unresolved status. [line 38](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiGateH.test.ts#L38) · [line 39](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiGateH.test.ts#L39) · [line 40](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiGateH.test.ts#L40)

### AC-PORT-006-01

Hosted workspace capabilities use scoped authority. [line 1749](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiBrowserApi.test.ts#L1749)

### AC-PORT-006-02

Hosted workspace reports live finance disabled. [line 1764](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiBrowserApi.test.ts#L1764)

### AC-TEL-004-01

Counted cash difference equals ₹1.00 in a rendered workflow. [line 3036](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiBrowserApi.test.ts#L3036)

### AC-TEL-004-02

Day close records a discrepancy for checker review. [line 3035](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiBrowserApi.test.ts#L3035)

### AC-TEL-005-02

Approved reopen returns the closed teller to open. [line 1722](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiBrowserApi.test.ts#L1722) · [line 3053](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiBrowserApi.test.ts#L3053)

### AC-PAY-001-01

Allocation mismatch rejected and authorized payment allocates principal and interest from the schedule. [line 1301](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiDeveloper2.test.ts#L1301) · [line 1332](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiDeveloper2.test.ts#L1332) · [line 1435](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiDeveloper2.test.ts#L1435) · [line 1463](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiDeveloper2.test.ts#L1463)

### AC-PAY-003-01

Cheque amount remains pending with no verified digital amount. [line 307](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiDeveloper2.test.ts#L307) · [line 308](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiDeveloper2.test.ts#L308)

### AC-PAY-003-02

Returned cheque restores principal and allocations and repeats idempotently. [line 1708](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiDeveloper2.test.ts#L1708) · [line 1720](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiDeveloper2.test.ts#L1720) · [line 1740](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiDeveloper2.test.ts#L1740) · [line 1741](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiDeveloper2.test.ts#L1741) · [line 1743](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiDeveloper2.test.ts#L1743)

### AC-PAY-005-01

Cheque return cannot proceed without a reason. [line 225](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiGateF.test.ts#L225) · [line 226](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/nidhiGateF.test.ts#L226)

### AC-PAY-006-02

Teller close includes the verified cash collected total. [line 2087](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiDeveloper2.test.ts#L2087) · [line 2089](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiDeveloper2.test.ts#L2089)

### AC-REC-001-02

Partial settlement updates paid counts and outstanding principal. [line 1794](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiDeveloper2.test.ts#L1794) · [line 1795](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiDeveloper2.test.ts#L1795) · [line 1796](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiDeveloper2.test.ts#L1796) · [line 1797](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiDeveloper2.test.ts#L1797)

### AC-SAV-002-01

Posted cash increases available balance while cheque intake increases only uncleared balance. [line 110](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp23SavPort.test.ts#L110) · [line 118](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp23SavPort.test.ts#L118)

### AC-SAV-003-02

Withdrawal above available funds and withdrawal of a frozen account fail. [line 121](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp23SavPort.test.ts#L121) · [line 158](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp23SavPort.test.ts#L158)

### AC-LON-002-02

Incomplete statutory evidence stays unresolved and a duplicate active FD pledge fails. [line 519](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiDeveloper2.test.ts#L519) · [line 781](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiDeveloper2.test.ts#L781) · [line 782](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiDeveloper2.test.ts#L782) · [line 970](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiDeveloper2.test.ts#L970)

### AC-REC-005-02

Write-off and subsequent disposal preserve explicit closure type and surplus. [line 500](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp19LonCol.test.ts#L500) · [line 553](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp19LonCol.test.ts#L553) · [line 554](https://github.com/nandha3d/loanapp/blob/ad16fd86ab37dacd763a9b5fb155f62a9dced688/tests/e2e-business/nidhiWp19LonCol.test.ts#L554)
