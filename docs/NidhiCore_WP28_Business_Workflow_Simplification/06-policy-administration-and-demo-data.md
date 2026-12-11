# 06 — Advanced policy administration and synthetic data

## Separate policy administration from operations

Keep approved `DEMO-POL-V1` available for the current date; show current, future, expired and rejected versions distinctly. Do not create a new overlapping policy for every transaction. The screenshot shows V0 (2024–2025), V1 (2026–2028) and pending V2 (2029–2030); verify stored exact timestamps before acting. Policy approval/rejection remains independent. Display real rule definitions, per-rule source and applicability, approved product parameters with their own effective versions (not falsely frozen into an unrelated policy), linked evidence and audit history. Prevent editing approved versions; new revisions follow approved transition rules. Review confirmation must bind the reviewed version and evidence on the server.

## Source catalogue and evidence

Create a reviewed catalogue for each internal rule: internal ID, plain-language title, jurisdiction/regime, actual statute/rule/subrule reference, official document title, publication date, effective period, official URL, retrieved date, archived document digest, review status and responsible CA/CS reviewer. A single source can support multiple checks, but internal IDs are never statutory citations. Source review is separate from policy approval. The agent must retrieve and verify authoritative official documents and applicable amendments with CA/CS; this specification does not certify law or provide guessed URLs. For unavailable sources display unavailable status and archived reviewed copy if authorized; external links must open safely. Never treat an HTTP 200 error page as a valid regulatory source. No uncontrolled server-side fetching of user-submitted URLs; if validation uses a fetch service, restrict approved hosts and prevent SSRF.

## Demo fixture correction

- Identify seeded placeholder URLs (`example.invalid`, broken MCA paths) and repeated-letter hashes. Label historical values legacy/synthetic/unverified. Do not mutate approved historical records silently.
- For new synthetic policy evidence, generate explicitly marked training documents, hash actual bytes, archive and link them. Keep genuine regulatory references separate from fictional company facts. Do not represent demo CA IDs as actual signatures.
- Seed idempotently through existing approved seed path, using stable business references; no production or shared database reset. Provide fixture manifest with tenant, branch, dates, product terms, member data, deposit and loan records, expected posting totals and evidence digests. Do not include passwords or access codes in docs.
- Create two coherent scenarios if approved: blocked compliance scenario (missing inputs/thresholds) and eligible synthetic exercise scenario supported by actual simulated underlying balances, counts, reserve and approved fixture policy. No hard-coded PASS, threshold relaxation, fake signatures or compliance hold bypass. If eligible fixture is not available, demonstrate rejected requests and permitted existing-obligation servicing honestly.
- Verify existing member count, statutory inputs and policy versions after migration. Never rely on earlier screenshot totals as the current database state.

## Statutory inputs / reporting

Maker submits evidence-backed statutory inputs and correct reference date, checker with entity authority independently reviews and approves. Show report data provenance, calculation date, current/historical limits and actual sign-off state. Exports are scoped, watermarked and audited. Missing input is not zero compliance; use a clear unavailable badge. Explain reserve, NOF and capital without presenting software defaults as current legal advice.
