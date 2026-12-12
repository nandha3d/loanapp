# Role journeys and unified approval inbox

## Maker → Checker → authorized executor

1. Maker opens the actual member/deposit/loan/cash record and selects a business action. Domain adapter creates/resumes draft, binds target and quote, evaluates facts and presents evidence needs inline.
2. Submit locks a revision and creates one linked task. Display readable case ref and Awaiting review. Do not activate the account or post money.
3. Checker opens task from Awaiting review; inspect actual revision, files, required human attestations and fresh machine checks. Return with actionable reasons, reject terminally, or approve stage. Never bulk approve unresolved human review.
4. Server persists independent review and prepares the exact stage authorization. If facts/quote changed, return/stale rather than auto-approve. No Maker technical finalize action. User sees next permissible business action in My Tasks and origin record.
5. If domain stage is nonfinancial admission/sanction, invoke its existing authorized command with the correct actor and binding; otherwise schedule a separate funding/collection task. Do not grant Checker cash authority by approving a request.
6. Executor opens authorized task, selects actual synthetic settlement evidence if needed, posts through canonical service. Server verifies exact binding and rechecks dynamic controls. Show receipt only after commit. If response lost, query status by idempotency key; no duplicate execution.
7. Timeline links evidence, reviews, decision, domain event, receipt, journal, reversals, source and timestamps. Users can inspect only authorized fields. Return makes new revision with changed fields; old authorization revoked/stale, history preserved.

## Inbox behavior

| Tab | Includes | Primary action |
|---|---|---|
| My Tasks | Own drafts, returned, authorized next-stage work assigned/allowed | Resume / Correct / Execute |
| Awaiting Review | Submitted items independently reviewable under scope | Review |
| Returned to Me | Maker-owned returned revision | Correct and resubmit |
| Ready to execute | Authorized stage with role and remaining conditions | Open record / post permitted action |
| Completed | Terminal actual domain results, rejection/cancel distinct | Inspect history |
| Exceptions | Failed, stale, unmatched or quarantined items | Resolve through appropriate reviewed path |

Server filtering, paging, sorting; count from same scoped query. Explicit branch or authorized entity scope. Task handover updates assignee only. Never overwrite original maker or reviewer. Link legacy ApprovalRequest and NidhiWorkflowRequest via verified canonical reference; do not dedup unrelated operations merely by subject. Show pending dependency and owner. No generic Approve button that can approve unrelated commands. Do not expose raw payloads or PII to viewers.

## Training journey (synthetic only)

Use maker, checker and teller accounts with verified distinct financial grants and same branch. Admin prepares eligible fixture, approved scheme, policy, branch limits, accounting period and bank/teller evidence. Do not require the learner to create a policy. Maker registers candidate, uploads synthetic KYC; Checker reviews; Maker submits membership if separate; checker authorizes admission; member becomes active only through canonical admission. Subscribe/pay/allot shares under actual stages. Open FD at ₹10,000 with approved 12-month scheme if available, approve opening, select matching synthetic funds, execute authorized funding; verify one contribution and journal. Open secured loan using permitted collateral and quote, approve sanction then funding, post repayment through permitted collection, count cash and close. Review ledger and policy decision trace from linked records. If any fixture fails, present actual blocker and fix fixture under authorized governance; never bypass.
