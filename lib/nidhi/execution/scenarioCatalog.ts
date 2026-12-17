import type { PaymentOutcomeType } from './types';

export type ScenarioGroup =
  | 'PAYMENT_SETTLEMENT'
  | 'FIXED_DEPOSITS'
  | 'RECURRING_DEPOSITS'
  | 'SAVINGS'
  | 'SECURED_LENDING'
  | 'COLLATERAL_CUSTODY'
  | 'ACCOUNTING_RECONCILIATION'
  | 'SECURITY_AUTHORIZATION'
  | 'CONCURRENCY'
  | 'FAILURE_RECOVERY';

export type ScenarioDefinition = {
  code: string;
  title: string;
  group: ScenarioGroup;
  criteriaIds: string[];
  description: string;
  defaultAmount: string;
  defaultOutcome: PaymentOutcomeType;
  supportsPauseCheckpoint: boolean;
};

export type ScenarioConfigInput = {
  memberId?: string;
  schemeCode?: string;
  accountId?: string;
  amount?: string;
  transactionDate?: string;
  businessDate?: string;
  paymentOutcome?: PaymentOutcomeType;
  callbackDelayMs?: number;
  duplicateCallbackCount?: number;
  settlementOutcome?: 'CONFIRMED' | 'PENDING' | 'REVERSED' | 'PARTIAL';
  failureInjectionPoint?: 'NONE' | 'TIMEOUT_AFTER_SUBMIT' | 'CONFLICT_AMOUNT' | 'WORKER_RESTART';
  pauseAfterStep?: number;
  seed?: string;
};

export const SANDBOX_SCENARIO_CATALOG: ScenarioDefinition[] = [
  {
    code: 'SBX_SC01_UNKNOWN_PAYMENT_RECOVERY',
    title: 'Unknown External Payment Outcome & Webhook Replay Recovery (P4-00-AC07B)',
    group: 'FAILURE_RECOVERY',
    criteriaIds: ['P4-00-AC07B'],
    description: 'Authorizes intent, simulates provider timeout -> PENDING_RECONCILIATION, blocks retry duplicate transfer, recovers via delayed valid HMAC webhook + ignores duplicate replay across worker restart.',
    defaultAmount: '25000.00',
    defaultOutcome: 'TIMEOUT',
    supportsPauseCheckpoint: true,
  },
  {
    code: 'SBX_SC02_FD_SETTLEMENT_GUARD',
    title: 'FD Duplicate Settlement, Changed Destination Review & Renewal Hold (P4-10-AC12B)',
    group: 'FIXED_DEPOSITS',
    criteriaIds: ['P4-10-AC12B'],
    description: 'Verifies Virtual Payout intent idempotency, independent re-review requirement on changed payout destination, and renewal scheme unavailability protection.',
    defaultAmount: '50000.00',
    defaultOutcome: 'SUCCESS',
    supportsPauseCheckpoint: true,
  },
  {
    code: 'SBX_SC03_RD_LATE_ACCRUAL_REVERSAL_MATURITY',
    title: 'RD Late/Partial Instalments, BusinessClock Accrual, Reversal & Cash-Flow Maturity',
    group: 'RECURRING_DEPOSITS',
    criteriaIds: ['P4-11-AC10A', 'P4-11-AC11A', 'P4-11-AC12A'],
    description: 'Tests RD receipt allocation order, forward BusinessClock progression, accrual integrity, and actual cash-flow settlement checks.',
    defaultAmount: '1000.00',
    defaultOutcome: 'SUCCESS',
    supportsPauseCheckpoint: true,
  },
  {
    code: 'SBX_SC04_SAVINGS_CONCURRENCY_CHECK',
    title: 'Savings Cleared Balance, Cheque Prohibition & Concurrency Guard',
    group: 'SAVINGS',
    criteriaIds: ['P4-12-AC07B', 'P4-12-AC08A'],
    description: 'Validates Savings payment intent idempotency, cheque ban, and schema/scheme balance invariants in the active company.',
    defaultAmount: '5000.00',
    defaultOutcome: 'SUCCESS',
    supportsPauseCheckpoint: false,
  },
  {
    code: 'SBX_SC05_LENDING_OVERDUE_DISPOSAL',
    title: 'Multi-Step Overdue Secured Loan Notice, Waiting Period & Authorized Disposal',
    group: 'SECURED_LENDING',
    criteriaIds: ['P4-13-AC16A', 'P4-13-AC16B', 'P4-13-AC15B'],
    description: 'Verifies overdue loan recovery notice evidence, waiting-period block against premature disposal, custody audit, and bank proceeds reconciliation.',
    defaultAmount: '75000.00',
    defaultOutcome: 'SUCCESS',
    supportsPauseCheckpoint: true,
  },
  {
    code: 'SBX_SC06_BANK_RECONCILIATION_MISMATCH',
    title: 'Virtual Bank Statement Discrepancy & Single-Consumption Guard',
    group: 'ACCOUNTING_RECONCILIATION',
    criteriaIds: ['P4-00-AC07B', 'P4-11-AC07B'],
    description: 'Emits synthetic Virtual Bank lines, tests unmatched/duplicate discrepancies, and blocks cross-account reuse of consumed settlement references.',
    defaultAmount: '12000.00',
    defaultOutcome: 'SUCCESS',
    supportsPauseCheckpoint: false,
  },
  {
    code: 'SBX_SC07_PROD_ISOLATION_READINESS',
    title: 'Execution Router Isolation & Production Readiness Gate Inspection',
    group: 'SECURITY_AUTHORIZATION',
    criteriaIds: ['P4-00-AC01A', 'P4-00-AC02A'],
    description: 'Verifies sandbox/production credential boundaries, BusinessClock prod lock, and live NO-GO prerequisite checklist.',
    defaultAmount: '0.00',
    defaultOutcome: 'SUCCESS',
    supportsPauseCheckpoint: false,
  },
  {
    code: 'SBX_SC08_PAYMENT_WEBHOOK_NEGATIVE_MATRIX',
    title: 'Webhook Invalid Signature, Expired Timestamp, Scope Spoof & Conflict Matrix',
    group: 'PAYMENT_SETTLEMENT',
    criteriaIds: ['P4-00-AC07B', 'P4-11-AC07B'],
    description: 'Submits invalid HMAC, expired timestamp, cross-branch/cross-account spoof, and conflicting amount callbacks to verify fail-closed rejection.',
    defaultAmount: '15000.00',
    defaultOutcome: 'PENDING',
    supportsPauseCheckpoint: false,
  },
  {
    code: 'SBX_SC09_CONCURRENT_CALLBACK_SERIALIZATION',
    title: 'Concurrent Webhook & Double-Click Intent Serialization Lock',
    group: 'CONCURRENCY',
    criteriaIds: ['P4-00-AC06B', 'P4-00-AC07B'],
    description: 'Fires concurrent payment intent retries and duplicate signed callbacks to confirm exact-once settlement with DB row locking.',
    defaultAmount: '10000.00',
    defaultOutcome: 'UNKNOWN',
    supportsPauseCheckpoint: false,
  },
  {
    code: 'SBX_SC10_CUSTODY_RELEASE_BLOCK_ACTIVE_LOAN',
    title: 'Collateral Dual Custody & Release Block While Linked Loan Active',
    group: 'COLLATERAL_CUSTODY',
    criteriaIds: ['P4-13-AC15B', 'P4-13-AC06B'],
    description: 'Audits custody records and confirms collateral cannot be released while linked secured loans remain open.',
    defaultAmount: '40000.00',
    defaultOutcome: 'SUCCESS',
    supportsPauseCheckpoint: false,
  },
  {
    code: 'SB_01_EXACT_INBOUND',
    title: 'SB-01 · Exact Approved Inbound Payment & Matching Bank Line',
    group: 'PAYMENT_SETTLEMENT',
    criteriaIds: ['P5-00-AC04A', 'P5-15-AC08A'],
    description: 'Submits exact approved inbound FD payment intent, verifies signed callback and single matching statement line.',
    defaultAmount: '50000.00',
    defaultOutcome: 'SUCCESS',
    supportsPauseCheckpoint: false,
  },
  {
    code: 'SB_02_EXACT_OUTBOUND_DEDUP',
    title: 'SB-02 · Outbound Authorized Request & Double-Click Dedup',
    group: 'PAYMENT_SETTLEMENT',
    criteriaIds: ['P5-00-AC04A', 'P5-00-AC04B'],
    description: 'Submits approved outbound settlement once; duplicate click returns idempotent replay without second transfer.',
    defaultAmount: '54000.00',
    defaultOutcome: 'SUCCESS',
    supportsPauseCheckpoint: false,
  },
  {
    code: 'SB_03_TIMEOUT_UNKNOWN_RECOVERY',
    title: 'SB-03 · Provider Timeout -> UNKNOWN Hold & Poll/Webhook Recovery',
    group: 'FAILURE_RECOVERY',
    criteriaIds: ['P5-00-AC05A', 'P5-00-AC05B', 'P4-00-AC07B'],
    description: 'Simulates adapter timeout -> PENDING_RECONCILIATION, blocks duplicate send, reconciles once on delayed callback.',
    defaultAmount: '25000.00',
    defaultOutcome: 'TIMEOUT',
    supportsPauseCheckpoint: true,
  },
  {
    code: 'SB_04_DUPLICATE_CONFLICT_CALLBACK',
    title: 'SB-04 · Duplicate Callback Replay vs Divergent Payload Conflict Hold',
    group: 'PAYMENT_SETTLEMENT',
    criteriaIds: ['P5-00-AC06A', 'P5-00-AC06B'],
    description: 'Ignores identical duplicate callback and isolates same-ref divergent amount into CONFLICT_HELD.',
    defaultAmount: '15000.00',
    defaultOutcome: 'PENDING',
    supportsPauseCheckpoint: false,
  },
  {
    code: 'SB_05_OUT_OF_ORDER_NO_REGRESSION',
    title: 'SB-05 · Out-of-Order Success Before Pending Callback',
    group: 'CONCURRENCY',
    criteriaIds: ['P5-00-AC06A'],
    description: 'Confirms intent first, then processes delayed non-confirm callback without regressing terminal confirmed state.',
    defaultAmount: '10000.00',
    defaultOutcome: 'PENDING',
    supportsPauseCheckpoint: false,
  },
  {
    code: 'SB_06_FAILURE_SAFE_RETRY',
    title: 'SB-06 · Provider Failure Followed by Authorized Safe Retry',
    group: 'FAILURE_RECOVERY',
    criteriaIds: ['P5-00-AC05B', 'P5-00-AC07A'],
    description: 'Records FAILED callback safely then allows distinct retry intent while blocking UNKNOWN double-send.',
    defaultAmount: '12000.00',
    defaultOutcome: 'PENDING',
    supportsPauseCheckpoint: false,
  },
  {
    code: 'SB_07_NEGATIVE_SECURITY_SCOPE',
    title: 'SB-07 · Invalid Signature, Expired Timestamp & Cross-Scope Spoof Rejection',
    group: 'SECURITY_AUTHORIZATION',
    criteriaIds: ['P5-00-AC06B', 'P5-00-AC01B'],
    description: 'Rejects forged HMAC (401), expired window (400), and cross-tenant/account spoof (403) cleanly.',
    defaultAmount: '15000.00',
    defaultOutcome: 'PENDING',
    supportsPauseCheckpoint: false,
  },
  {
    code: 'SB_08_CRASH_BEFORE_GL_RECOVERY',
    title: 'SB-08 · Crash After Provider Confirmation Before GL -> Single Recovery',
    group: 'FAILURE_RECOVERY',
    criteriaIds: ['P5-00-AC07A', 'P5-00-AC07B'],
    description: 'Recovers interrupted confirmed payment via delayed callback/query with exactly one durable settlement ref.',
    defaultAmount: '20000.00',
    defaultOutcome: 'CRASH_AFTER_CONFIRM',
    supportsPauseCheckpoint: true,
  },
  {
    code: 'SB_09_CRASH_AFTER_GL_DOC_RETRY',
    title: 'SB-09 · Crash After GL Commit -> Replay Receipt & Retry Document Independently',
    group: 'FAILURE_RECOVERY',
    criteriaIds: ['P5-00-AC07A', 'P4-00-AC07A'],
    description: 'Returns idempotent financial intent on retry without double transfer while isolating independent doc retry.',
    defaultAmount: '30000.00',
    defaultOutcome: 'SUCCESS',
    supportsPauseCheckpoint: false,
  },
  {
    code: 'SB_10_COMPETING_STATEMENT_MATCH',
    title: 'SB-10 · Competing Duplicate Bank Statement Line & Cross-Account Guard',
    group: 'ACCOUNTING_RECONCILIATION',
    criteriaIds: ['P5-15-AC29A', 'P5-15-AC29B'],
    description: 'Ensures single bank line consumption across competing matches and holds divergent amount/direction.',
    defaultAmount: '12000.00',
    defaultOutcome: 'SUCCESS',
    supportsPauseCheckpoint: false,
  },
  {
    code: 'SB_11_MODE_ISOLATION_NETWORK_SPY',
    title: 'SB-11 · Mode Isolation, Prod Flag Quarantine & Zero Live Network Spy',
    group: 'SECURITY_AUTHORIZATION',
    criteriaIds: ['P5-00-AC02A', 'P5-00-AC02B', 'P5-00-AC03A', 'P5-00-AC03B'],
    description: 'Rejects sandbox callbacks in prod (403), fails closed without release auth, and asserts 0 live network calls.',
    defaultAmount: '5000.00',
    defaultOutcome: 'SUCCESS',
    supportsPauseCheckpoint: false,
  },
  {
    code: 'SB_12_UNKNOWN_DAY_CLOSE_HOLD',
    title: 'SB-12 · Unknown Cutoff Holds Day Close Until Verified Reconciliation',
    group: 'ACCOUNTING_RECONCILIATION',
    criteriaIds: ['P5-15-AC34A', 'P5-15-AC34B'],
    description: 'Verifies PENDING_RECONCILIATION payment holds teller day-end close until verified webhook clears the hold.',
    defaultAmount: '8000.00',
    defaultOutcome: 'UNKNOWN',
    supportsPauseCheckpoint: false,
  },
  {
    code: 'SB_13_RD_LATE_MISSED_REVERSAL',
    title: 'SB-13 · RD Early/Late/Partial, BusinessClock Advance & Reversal',
    group: 'RECURRING_DEPOSITS',
    criteriaIds: ['P5-15-AC12A', 'P5-15-AC13A', 'P5-15-AC14A'],
    description: 'Executes dated RD cash-flow lifecycle using SandboxBusinessClock without fabricated future receipts.',
    defaultAmount: '1000.00',
    defaultOutcome: 'SUCCESS',
    supportsPauseCheckpoint: false,
  },
  {
    code: 'SB_14_OVERDUE_LOAN_DISPOSAL',
    title: 'SB-14 · Overdue Loan Notice, Governance Block & Proceeds Allocation',
    group: 'SECURED_LENDING',
    criteriaIds: ['P5-15-AC25A', 'P5-15-AC25B', 'P4-13-AC16B'],
    description: 'Verifies multi-step overdue loan disposal controls, proceeds settlement, and no automatic write-off.',
    defaultAmount: '75000.00',
    defaultOutcome: 'SUCCESS',
    supportsPauseCheckpoint: false,
  },
  {
    code: 'SB_15_FD_MATURITY_RENEWAL_DEST',
    title: 'SB-15 · FD Maturity Replay, Changed Destination & Renewal Unavailable Hold',
    group: 'FIXED_DEPOSITS',
    criteriaIds: ['P5-15-AC09B', 'P4-10-AC12B'],
    description: 'Ensures single FD maturity settlement, re-review on changed bank destination, and renewal hold preservation.',
    defaultAmount: '54000.00',
    defaultOutcome: 'SUCCESS',
    supportsPauseCheckpoint: false,
  },
];

export function listScenarioCatalog() {
  return SANDBOX_SCENARIO_CATALOG;
}
