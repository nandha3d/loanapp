# NidhiCore V3 — PR Merge Readiness & Sequential Integration Plan

**Target Integration Branch:** `origin/nidhi-care` (`d8c0ea04`)  
**Validation Date:** 2026-12-06

---

## 1. PR Stack Readiness

| PR | Branch | Synchronized Commit | Migrated MySQL Check | Decision |
|---|---|---|---|---|
| **#17** | `feature/nidhi-v3-secured-lending` | `def96995` | 16 SQL migrations, 0 drift, `test:ci:nidhi-dev2` PASS | **GO** (first to merge into `nidhi-care`) |
| **#18** | `feature/nidhi-unified-collections` | `062ec94c` | 17 SQL migrations, 0 drift, `test:ci:nidhi-dev2` PASS | **GO** (merge second, after retargeting to updated `nidhi-care`) |
| **#19** | `feature/nidhi-teller-day-end` | `d9f5d0c4` | 18 SQL migrations, 0 drift, `test:ci:nidhi-dev2` PASS | **GO** (merge third, after PR #18) |
| **#20** | `feature/nidhi-compliance-operations` | Head on `feature/nidhi-compliance-operations` | 19 SQL migrations, 0 drift, `test:ci:nidhi` 20/20 + `test:ci:nidhi-dev2` PASS + `nidhiBrowserApi` 1/1 PASS + `nidhi:provision-sandbox` PASS + `test:ci` PASS + webpack build PASS | **GO** (merge fourth, after PR #19) |
| **#11** | `feature/nidhi-secured-lending` | `13bdc233` | Ancestor of `origin/nidhi-care` (`git merge-base --is-ancestor` exited `0`) | **CLOSE AS SUPERSEDED** |
| — | `feature/nidhi-teller-foundation` | Superseded | Superseded by PR #19 | **DO NOT MERGE** |

---

## 2. Authorized Merge Sequence (Pending Owner Approval & Remote Push)

1. Push updated heads for PRs #17, #18, #19, and #20 to `origin` (note: local host TLS `schannel: SEC_E_UNTRUSTED_ROOT` must be bypassed or pushed from an authorized environment).
2. Obtain independent developer review and explicit owner authorization.
3. Merge PR #17 into `nidhi-care`; verify post-merge GitHub Actions CI passes on the exact merged commit.
4. Retarget/synchronize PR #18 onto updated `nidhi-care`; verify exact PR head CI; merge PR #18.
5. Repeat sequentially for PR #19 and PR #20, then run final post-merge integration regression.
6. Close PR #11 (`feature/nidhi-secured-lending`) with reference to `origin/nidhi-care` ancestry and PR #17.
