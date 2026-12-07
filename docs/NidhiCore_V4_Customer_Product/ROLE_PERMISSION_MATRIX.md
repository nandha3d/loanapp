# Local workspace access by role

The local context endpoint requires the Nidhi local demo profile, the tenant opt-in, an active subscription for `microlending`, and a current staff session. Each request resolves one active branch.

| Role or identity | Context read | Branch selection | Financial authority shown |
| --- | --- | --- | --- |
| Company superadmin | Allowed within assigned scope | Owned active branch with microlending access | Current maker, checker or teller grants. Superadmin status confers no such grant. |
| Admin, maker or checker | Allowed within assigned scope | Assigned active branch | Current scoped grant with independent maker/checker rules. |
| Agent or teller | Allowed within assigned scope | Assigned active branch | Current teller grant if present. |
| Staff with no financial grant | Allowed within assigned scope | Branch rules for the staff role | No financial grant. |
| Developer, inactive staff, anonymous user or failed scope | Denied | Denied | No role or authority response. |

The context supplies the `viewDashboard` admission capability. Dedicated finance, compliance, read-only and branch manager permissions need their applicable customer workflow contracts and browser verification. Hosted UAT and production are separate release profiles.

The central Developer registry requires a current Developer account in the configured platform tenant and a password session with authenticator verification. The registry grants draft and local validation actions only. The same Developer role is denied by the customer workspace context.
