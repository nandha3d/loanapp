# NidhiCore Finance client demo credentials

Issue access only to approved named recipients in the isolated synthetic sandbox. Confirm the username or member number belongs to the intended synthetic record. Share the login URL independently from any password or code. Keep CLI output out of shared logs, screenshots and evidence files.

## Staff access

With the `dc` function from [the deployment runbook](DEPLOYMENT_RUNBOOK.md), issue an invitation for an existing named staff account. Use the shortest approved access window, between one and seven days. Assign `--viewer=1` for client preview. The CLI returns the reset URL, single-use code and expiry. Hosted staff authentication requires a current named access assignment.

```bash
dc --profile ops run --rm -T ops npm run nidhi:invite-hosted-demo -- --username=approved.demo.user --days=2 --viewer=1
```

Recipients enter the one-time code on the reset page, set a password and sign in to `/nidhi/login`. Operators reissue lost or expired credentials. Existing authenticator enrollment remains required at sign-in when configured. Approve maker, checker and teller authority independently before interactive use.

## Member access

```bash
dc --profile ops run --rm -T ops npm run nidhi:invite-hosted-demo -- --member-number=MEM-SYNTHETIC --days=2
```

The recipient signs in at `/nidhi/member/login` with the member number and the expiring access code. Reissuing the code revokes sessions tied to the old code. To revoke the credential and all associated sessions, run the same member command with `--revoke`.

| User | Access during read-only preview |
|---|---|
| Named staff viewer | Branch-scoped registers, dashboards and watermarked exports |
| Named staff maker or checker | Read-only preview while the hosted profile stays read-only |
| Synthetic member | Own accounts, request history and payment history |

Client credentials remain pending owner authorization and release acceptance.
