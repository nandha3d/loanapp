# Gate D fixed-deposit accounts

The draft implements sandbox account applications, independent approval, verified bank funding and append-only accruals. It keeps the approved product version and quote fixed. The shared web and mobile register reads scoped posted principal and the contractual maturity date. Clients perform no money calculations.

On 4 December 2026, `npm run test:ci:nidhi` applied all six additive migrations on fresh EnvKit MySQL 8.4.4, reported zero Prisma drift and passed 12 tests. The FD test verified an altered quote rejection, a separate checker, no asset or liability before funding, exact matched bank evidence, concurrent replay, and ₹28.08 of synthetic one-day accrual on ₹100,000 at 10.25% actual/365. Six-locale dictionary checks passed. Playwright in Edge verified member search, exact principal, anonymous API denial and 320 px rendering. Targeted Flutter analysis and the workspace tests passed.

Financial data commands remain offline and sandbox-only. The register is read-only. Production use requires approved product sheets, accounting and tax mappings, signed closure cases, closure and payout services, and approved statutory documents. These conditions remain open.
