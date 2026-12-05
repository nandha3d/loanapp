# Gate C membership and share evidence

The draft reuses the five member and share model names from Developer 2's schema proposal. `Customer` remains the owner of the existing CIF and KYC case. The new tables are additive. Developer 1 owns their migration.

| Scope | Verification |
|---|---|
| Membership and nominees | The sandbox service requires current scoped terms, an independently verified customer KYC record and a separate checker. It rejects a minor fixture and a cross-branch approval. Nominee revisions preserve effective date and prior records, require guardian evidence when applicable and add up to exactly 100%. |
| Shares | The maker requests a share count. The server calculates the value from independently approved terms. Matched bank funding posts pending subscription. Subsequent allotment posts equity, assigns a unique certificate range and writes the immutable share register in one transaction. Replays and concurrent calls produce one result. |
| Workspace | The read-only register shows membership and KYC status and posted shares through the scoped v1 API. It uses the existing web and Flutter workspace and all six locales. Full document issuance requires approved templates and evidence from the later settlement gate. |

Tested implementation `150dde0256da33b2b77ebda2b4c5ed0721301bfc` on 4 December 2026. `npm run test:ci:nidhi` applied all four migrations to the pre-governance baseline on disposable EnvKit MySQL 8.4.4. Prisma validated with zero drift. All 10 tests passed. The suite covers same-CIF signup, KYC and maker/checker denial, branch scope, replay, concurrent subscription and allotment, SQL immutability, and the member share minimum. Calculation baseline passed 185/185. Typecheck, targeted ESLint, and six-locale checks passed. Playwright in Edge verified authenticated member search by CIF, the exact posted share count, no horizontal overflow at 320 px, and 401 for anonymous requests.

The draft leaves live KYC providers, capital transfers, membership exit, beneficiary changes, dividend payment, and statutory documents gated. Obtain approved KYC methods and customer forms and revalidate share transfer and exit against all active lending and deposit obligations before exposing those commands. The writable sandbox services are invoked by synthetic tests. The public application has no financial mutation route.

On 5 December 2026, a synthetic review reproduced a ₹100 share subscription refund after allotment that left ten shares issued and a negative pending subscription balance. The new regression verifies that the refund fails while the dependent allotment remains effective, the pending balance stays zero, and the bank evidence stays unmatched. The four-migration EnvKit suite passed all ten tests with zero drift.
