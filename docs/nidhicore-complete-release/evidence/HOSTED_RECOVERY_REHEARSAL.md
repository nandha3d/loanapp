# Hosted recovery rehearsal

On 11 December 2026 at 17:12:22 IST, an isolated Docker rehearsal on the Hostinger VPS restored a copy of the hosted synthetic database. The rehearsal inserted one synthetic PNG through the scoped evidence upload service and recovered it through the authorized download service. Downloaded bytes matched the fixture. The original hosted demo and ZoloFunds ERP remained available.

| Check | Result |
|---|---|
| Last durable marker | Present after restore |
| Post-snapshot marker | Absent after restore |
| Rehearsal RPO | 2.372 seconds |
| Rehearsal RTO | 18.082 seconds through health, login routes, fingerprint and attachment verification |
| Application rollback | Started prior revision `6445d322` on the restored database. Staff and member login returned 200. Ledger and evidence fingerprint matched after rollback. |
| ZoloFunds ERP | HTTP 200 before and after |

```text
snapshot UTC                 2026-12-11T11:42:22Z
encrypted archive SHA-256    245d6220eb59cd126925f662d566c83e44363e4928db18068023dac91445f548
source fingerprint SHA-256   beeded8e1f3a542f4c84e244c61ce2d24c3cead8db23ffd0d130a4e095dc87ab
restored fingerprint SHA-256 beeded8e1f3a542f4c84e244c61ce2d24c3cead8db23ffd0d130a4e095dc87ab
downloaded PNG SHA-256       78652091631e27d25a8fc7da8d5ec8e81d040b3084b0b0cefb1ea37efd7e7d64
current image                sha256:dae01126e96a81fa4e76f98f2e278a1433577226f5efc4f756c46ffa2d8d4f9b
rollback image               sha256:65c8f2cbbb9085dd442045f441132a705bc64cfbce2aae707f14efa7c09a6330
```

The fingerprint covers financial events, journals, bank lines, receipts, encrypted evidence and trigger definitions. The temporary archive key protected the rehearsal dump. The rehearsal used the live runtime's configured attachment key through a restricted file. Independent recovery of the key from its designated secret store, recurring backup monitoring and owner-approved recovery objectives are pending.

[Rehearsal script](../../../scripts/rehearse-nidhi-hosted-restore.sh) · [Attachment fixture](../../../scripts/nidhi-recovery-attachment.ts) · [Unsigned recovery objective review](APPROVAL_MOCKUPS.md#ac-plt-005-02--recovery-objectives-review)
