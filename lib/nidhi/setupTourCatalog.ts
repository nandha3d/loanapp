import {
  NIDHI_CUSTOMER_ACCOUNTING_PATH,
  NIDHI_CUSTOMER_APP_PATH,
  NIDHI_CUSTOMER_COLLECTIONS_PATH,
  NIDHI_CUSTOMER_COMPANY_PATH,
  NIDHI_CUSTOMER_COMPANY_SETUP_PATH,
  NIDHI_CUSTOMER_DEPOSITS_PATH,
  NIDHI_CUSTOMER_LENDING_PATH,
  NIDHI_CUSTOMER_MEMBERS_PATH,
  NIDHI_CUSTOMER_SANDBOX_PATH,
  NIDHI_CUSTOMER_SHARES_PATH,
  NIDHI_CUSTOMER_STAFF_PATH,
  NIDHI_CUSTOMER_TELLER_PATH,
} from './edition';

export const NIDHI_TOUR_VERSION = 1;
export const NIDHI_TOUR_SETTING_GROUP = 'nidhi_setup_tour';

export type TourStageId =
  | 'bootstrap'
  | 'phase1'
  | 'phase2'
  | 'phase3'
  | 'phase4'
  | 'phase5_readiness'
  | 'phase5_ops';

export type TourStepStatus =
  | 'pending'
  | 'action_required'
  | 'waiting_review'
  | 'completed'
  | 'info';

export type TourAudience = 'all' | 'superadmin' | 'maker' | 'checker' | 'teller' | 'viewer';
export type TourUserRoleProfile = 'superadmin' | 'admin' | 'maker' | 'checker' | 'teller' | 'viewer';
export type TourRoleScope = 'role' | 'all';

export type TourStageDef = Readonly<{
  id: TourStageId;
  order: number;
  icon: string;
  titleKey: string;
  phaseLabel: string;
}>;

export type TourStepDef = Readonly<{
  id: string;
  order: number;
  stage: TourStageId;
  phaseNumber: 0 | 1 | 2 | 3 | 4 | 5;
  routePath: string;
  query: Readonly<Record<string, string>>;
  anchorSelector: string;
  fallbackRole: string;
  audiences: readonly TourAudience[];
  requiresSuperadmin?: boolean;
  sandboxOnly?: boolean;
  informational?: boolean;
  icon: string;
  titleKey: string;
  bodyKey: string;
  actionHintKey: string;
  roleTipKey: string;
}>;

export type PersistedTourState = {
  version: number;
  active: boolean;
  minimized: boolean;
  dismissedBanner: boolean;
  currentStepId: string;
  visitedStepIds: string[];
  updatedAt: string;
};

export type TourStepProgress = {
  id: string;
  status: TourStepStatus;
  visited: boolean;
  observedSummary: string | null;
  issues?: string[];
};

export type TourStageProgress = {
  id: TourStageId;
  completedCount: number;
  totalRequired: number;
  totalSteps: number;
};

export type TourFullStatePayload = {
  version: number;
  productionFinancialExecution: boolean;
  roleProfiles?: TourUserRoleProfile[];
  scope?: TourRoleScope;
  persisted: PersistedTourState;
  steps: TourStepProgress[];
  stages: TourStageProgress[];
  overallCompleted: number;
  overallRequired: number;
  nextRecommendedStepId: string | null;
};

export type TourSummaryPayload = {
  version: number;
  productionFinancialExecution: boolean;
  roleProfiles?: TourUserRoleProfile[];
  scope?: TourRoleScope;
  persisted: PersistedTourState;
  totalSteps: number;
  overallCompleted: number | null;
  overallRequired: number | null;
  nextRecommendedStepId: string | null;
};

export const NIDHI_SETUP_TOUR_STAGES: readonly TourStageDef[] = [
  { id: 'bootstrap', order: 0, icon: 'domain', titleKey: 'stageBootstrap', phaseLabel: '0' },
  { id: 'phase1', order: 1, icon: 'verified_user', titleKey: 'stagePhase1', phaseLabel: '1' },
  { id: 'phase2', order: 2, icon: 'account_tree', titleKey: 'stagePhase2', phaseLabel: '2' },
  { id: 'phase3', order: 3, icon: 'policy', titleKey: 'stagePhase3', phaseLabel: '3' },
  { id: 'phase4', order: 4, icon: 'inventory_2', titleKey: 'stagePhase4', phaseLabel: '4' },
  { id: 'phase5_readiness', order: 5, icon: 'fact_check', titleKey: 'stagePhase5Readiness', phaseLabel: '5A' },
  { id: 'phase5_ops', order: 6, icon: 'sync_alt', titleKey: 'stagePhase5Ops', phaseLabel: '5B' },
] as const;

export const NIDHI_SETUP_TOUR_STEPS: readonly TourStepDef[] = [
  // Stage 0 — Company, Branch & Team Bootstrap
  {
    id: 'boot-dashboard',
    order: 1,
    stage: 'bootstrap',
    phaseNumber: 0,
    routePath: NIDHI_CUSTOMER_APP_PATH,
    query: {},
    anchorSelector: '.nidhi-topbar-meta',
    fallbackRole: 'All Staff',
    audiences: ['all'],
    informational: true,
    icon: 'dashboard',
    titleKey: 'step_boot_dashboard_title',
    bodyKey: 'step_boot_dashboard_body',
    actionHintKey: 'step_boot_dashboard_action',
    roleTipKey: 'step_boot_dashboard_role',
  },
  {
    id: 'boot-company-profile',
    order: 2,
    stage: 'bootstrap',
    phaseNumber: 0,
    routePath: NIDHI_CUSTOMER_COMPANY_PATH,
    query: { tab: 'profile' },
    anchorSelector: '#panel-profile',
    fallbackRole: 'Superadmin',
    audiences: ['superadmin'],
    requiresSuperadmin: true,
    icon: 'business',
    titleKey: 'step_boot_company_profile_title',
    bodyKey: 'step_boot_company_profile_body',
    actionHintKey: 'step_boot_company_profile_action',
    roleTipKey: 'step_boot_company_profile_role',
  },
  {
    id: 'boot-branches',
    order: 3,
    stage: 'bootstrap',
    phaseNumber: 0,
    routePath: NIDHI_CUSTOMER_COMPANY_PATH,
    query: { tab: 'branches' },
    anchorSelector: '#panel-branches',
    fallbackRole: 'Superadmin',
    audiences: ['superadmin'],
    requiresSuperadmin: true,
    icon: 'store',
    titleKey: 'step_boot_branches_title',
    bodyKey: 'step_boot_branches_body',
    actionHintKey: 'step_boot_branches_action',
    roleTipKey: 'step_boot_branches_role',
  },
  {
    id: 'boot-staff-roles',
    order: 4,
    stage: 'bootstrap',
    phaseNumber: 0,
    routePath: NIDHI_CUSTOMER_STAFF_PATH,
    query: {},
    anchorSelector: '.nidhi-tabs',
    fallbackRole: 'Superadmin',
    audiences: ['superadmin'],
    requiresSuperadmin: true,
    icon: 'badge',
    titleKey: 'step_boot_staff_roles_title',
    bodyKey: 'step_boot_staff_roles_body',
    actionHintKey: 'step_boot_staff_roles_action',
    roleTipKey: 'step_boot_staff_roles_role',
  },

  // Stage 1 — Phase 1: Company Foundation & Statutory Setup
  {
    id: 'p1-overview',
    order: 5,
    stage: 'phase1',
    phaseNumber: 1,
    routePath: NIDHI_CUSTOMER_COMPANY_SETUP_PATH,
    query: { phase: '1' },
    anchorSelector: '[data-testid="phase1-case-header"]',
    fallbackRole: 'Admin',
    audiences: ['superadmin', 'maker', 'checker', 'viewer'],
    icon: 'flag',
    titleKey: 'step_p1_overview_title',
    bodyKey: 'step_p1_overview_body',
    actionHintKey: 'step_p1_overview_action',
    roleTipKey: 'step_p1_overview_role',
  },
  {
    id: 'p1-legal',
    order: 6,
    stage: 'phase1',
    phaseNumber: 1,
    routePath: NIDHI_CUSTOMER_COMPANY_SETUP_PATH,
    query: { phase: '1', section: 'legal', screen: 'P1-S02' },
    anchorSelector: '[data-testid="screen-p1-s02"]',
    fallbackRole: 'Maker / Checker',
    audiences: ['maker', 'checker'],
    icon: 'account_balance',
    titleKey: 'step_p1_legal_title',
    bodyKey: 'step_p1_legal_body',
    actionHintKey: 'step_p1_legal_action',
    roleTipKey: 'step_p1_legal_role',
  },
  {
    id: 'p1-applicability',
    order: 7,
    stage: 'phase1',
    phaseNumber: 1,
    routePath: NIDHI_CUSTOMER_COMPANY_SETUP_PATH,
    query: { phase: '1', section: 'applicability', screen: 'P1-S05' },
    anchorSelector: '[data-testid="screen-p1-s05"]',
    fallbackRole: 'Compliance / Checker',
    audiences: ['maker', 'checker'],
    icon: 'balance',
    titleKey: 'step_p1_applicability_title',
    bodyKey: 'step_p1_applicability_body',
    actionHintKey: 'step_p1_applicability_action',
    roleTipKey: 'step_p1_applicability_role',
  },
  {
    id: 'p1-financials',
    order: 8,
    stage: 'phase1',
    phaseNumber: 1,
    routePath: NIDHI_CUSTOMER_COMPANY_SETUP_PATH,
    query: { phase: '1', section: 'financials', screen: 'P1-S08' },
    anchorSelector: '[data-testid="screen-p1-s08"]',
    fallbackRole: 'Finance / Checker',
    audiences: ['maker', 'checker'],
    icon: 'paid',
    titleKey: 'step_p1_financials_title',
    bodyKey: 'step_p1_financials_body',
    actionHintKey: 'step_p1_financials_action',
    roleTipKey: 'step_p1_financials_role',
  },
  {
    id: 'p1-reserve',
    order: 9,
    stage: 'phase1',
    phaseNumber: 1,
    routePath: NIDHI_CUSTOMER_COMPANY_SETUP_PATH,
    query: { phase: '1', section: 'reserve', screen: 'P1-S11' },
    anchorSelector: '[data-testid="screen-p1-s11"]',
    fallbackRole: 'Finance / Checker',
    audiences: ['maker', 'checker'],
    icon: 'shield',
    titleKey: 'step_p1_reserve_title',
    bodyKey: 'step_p1_reserve_body',
    actionHintKey: 'step_p1_reserve_action',
    roleTipKey: 'step_p1_reserve_role',
  },
  {
    id: 'p1-readiness',
    order: 10,
    stage: 'phase1',
    phaseNumber: 1,
    routePath: NIDHI_CUSTOMER_COMPANY_SETUP_PATH,
    query: { phase: '1', section: 'readiness', screen: 'P1-S14' },
    anchorSelector: '[data-testid="screen-p1-s14"]',
    fallbackRole: 'Admin / Checker',
    audiences: ['superadmin', 'maker', 'checker', 'viewer'],
    icon: 'handshake',
    titleKey: 'step_p1_readiness_title',
    bodyKey: 'step_p1_readiness_body',
    actionHintKey: 'step_p1_readiness_action',
    roleTipKey: 'step_p1_readiness_role',
  },

  // Stage 2 — Phase 2: Operational Infrastructure
  {
    id: 'p2-overview',
    order: 11,
    stage: 'phase2',
    phaseNumber: 2,
    routePath: NIDHI_CUSTOMER_COMPANY_SETUP_PATH,
    query: { phase: '2' },
    anchorSelector: '[data-testid="phase2-case-header"]',
    fallbackRole: 'Admin',
    audiences: ['superadmin', 'maker', 'checker', 'viewer'],
    icon: 'hub',
    titleKey: 'step_p2_overview_title',
    bodyKey: 'step_p2_overview_body',
    actionHintKey: 'step_p2_overview_action',
    roleTipKey: 'step_p2_overview_role',
  },
  {
    id: 'p2-branches-staff',
    order: 12,
    stage: 'phase2',
    phaseNumber: 2,
    routePath: NIDHI_CUSTOMER_COMPANY_SETUP_PATH,
    query: { phase: '2', tab: 'sec05', screen: 'P2-S03' },
    anchorSelector: '[data-testid="phase2-section-05"]',
    fallbackRole: 'Admin / Maker',
    audiences: ['superadmin', 'maker', 'checker'],
    icon: 'account_tree',
    titleKey: 'step_p2_branches_staff_title',
    bodyKey: 'step_p2_branches_staff_body',
    actionHintKey: 'step_p2_branches_staff_action',
    roleTipKey: 'step_p2_branches_staff_role',
  },
  {
    id: 'p2-bank-accounting',
    order: 13,
    stage: 'phase2',
    phaseNumber: 2,
    routePath: NIDHI_CUSTOMER_COMPANY_SETUP_PATH,
    query: { phase: '2', tab: 'sec06', screen: 'P2-S08' },
    anchorSelector: '[data-testid="phase2-section-06"]',
    fallbackRole: 'Finance / Checker',
    audiences: ['maker', 'checker'],
    icon: 'account_balance',
    titleKey: 'step_p2_bank_accounting_title',
    bodyKey: 'step_p2_bank_accounting_body',
    actionHintKey: 'step_p2_bank_accounting_action',
    roleTipKey: 'step_p2_bank_accounting_role',
  },
  {
    id: 'p2-membership-shares',
    order: 14,
    stage: 'phase2',
    phaseNumber: 2,
    routePath: NIDHI_CUSTOMER_COMPANY_SETUP_PATH,
    query: { phase: '2', tab: 'sec07', screen: 'P2-S14' },
    anchorSelector: '[data-testid="phase2-section-07"]',
    fallbackRole: 'Compliance / Checker',
    audiences: ['maker', 'checker'],
    icon: 'card_membership',
    titleKey: 'step_p2_membership_shares_title',
    bodyKey: 'step_p2_membership_shares_body',
    actionHintKey: 'step_p2_membership_shares_action',
    roleTipKey: 'step_p2_membership_shares_role',
  },
  {
    id: 'p2-tasks-handoff',
    order: 15,
    stage: 'phase2',
    phaseNumber: 2,
    routePath: NIDHI_CUSTOMER_COMPANY_SETUP_PATH,
    query: { phase: '2', tab: 'tasks', screen: 'P2-S02' },
    anchorSelector: '[data-testid="screen-p2-s02"]',
    fallbackRole: 'Checker',
    audiences: ['checker'],
    icon: 'fact_check',
    titleKey: 'step_p2_tasks_handoff_title',
    bodyKey: 'step_p2_tasks_handoff_body',
    actionHintKey: 'step_p2_tasks_handoff_action',
    roleTipKey: 'step_p2_tasks_handoff_role',
  },

  // Stage 3 — Phase 3: Financial Policies
  {
    id: 'p3-overview',
    order: 16,
    stage: 'phase3',
    phaseNumber: 3,
    routePath: NIDHI_CUSTOMER_COMPANY_SETUP_PATH,
    query: { phase: '3' },
    anchorSelector: '[data-testid="phase3-case-header"]',
    fallbackRole: 'Admin',
    audiences: ['superadmin', 'maker', 'checker', 'viewer'],
    icon: 'policy',
    titleKey: 'step_p3_overview_title',
    bodyKey: 'step_p3_overview_body',
    actionHintKey: 'step_p3_overview_action',
    roleTipKey: 'step_p3_overview_role',
  },
  {
    id: 'p3-limits',
    order: 17,
    stage: 'phase3',
    phaseNumber: 3,
    routePath: NIDHI_CUSTOMER_COMPANY_SETUP_PATH,
    query: { phase: '3', tab: 'limits', screen: 'P3-S03' },
    anchorSelector: '[data-testid="screen-p3-s03"]',
    fallbackRole: 'Finance / Checker',
    audiences: ['maker', 'checker'],
    icon: 'tune',
    titleKey: 'step_p3_limits_title',
    bodyKey: 'step_p3_limits_body',
    actionHintKey: 'step_p3_limits_action',
    roleTipKey: 'step_p3_limits_role',
  },
  {
    id: 'p3-tax',
    order: 18,
    stage: 'phase3',
    phaseNumber: 3,
    routePath: NIDHI_CUSTOMER_COMPANY_SETUP_PATH,
    query: { phase: '3', tab: 'tax', screen: 'P3-S07' },
    anchorSelector: '[data-testid="screen-p3-s07"]',
    fallbackRole: 'Finance / Checker',
    audiences: ['maker', 'checker'],
    icon: 'receipt_long',
    titleKey: 'step_p3_tax_title',
    bodyKey: 'step_p3_tax_body',
    actionHintKey: 'step_p3_tax_action',
    roleTipKey: 'step_p3_tax_role',
  },
  {
    id: 'p3-closure',
    order: 19,
    stage: 'phase3',
    phaseNumber: 3,
    routePath: NIDHI_CUSTOMER_COMPANY_SETUP_PATH,
    query: { phase: '3', tab: 'closure', screen: 'P3-S11' },
    anchorSelector: '[data-testid="screen-p3-s11"]',
    fallbackRole: 'Compliance / Checker',
    audiences: ['maker', 'checker'],
    icon: 'event_busy',
    titleKey: 'step_p3_closure_title',
    bodyKey: 'step_p3_closure_body',
    actionHintKey: 'step_p3_closure_action',
    roleTipKey: 'step_p3_closure_role',
  },
  {
    id: 'p3-disclosures-tasks',
    order: 20,
    stage: 'phase3',
    phaseNumber: 3,
    routePath: NIDHI_CUSTOMER_COMPANY_SETUP_PATH,
    query: { phase: '3', tab: 'disclosures', screen: 'P3-S15' },
    anchorSelector: '[data-testid="screen-p3-s15"]',
    fallbackRole: 'Compliance / Checker',
    audiences: ['maker', 'checker'],
    icon: 'description',
    titleKey: 'step_p3_disclosures_tasks_title',
    bodyKey: 'step_p3_disclosures_tasks_body',
    actionHintKey: 'step_p3_disclosures_tasks_action',
    roleTipKey: 'step_p3_disclosures_tasks_role',
  },

  // Stage 4 — Phase 4: Product Schemes & Account Lifecycle Setup
  {
    id: 'p4-readiness',
    order: 21,
    stage: 'phase4',
    phaseNumber: 4,
    routePath: NIDHI_CUSTOMER_COMPANY_SETUP_PATH,
    query: { phase: '4', tab: 'readiness' },
    anchorSelector: '.nidhi-p4-grid',
    fallbackRole: 'Product Maker',
    audiences: ['superadmin', 'maker', 'checker', 'viewer'],
    icon: 'fact_check',
    titleKey: 'step_p4_readiness_title',
    bodyKey: 'step_p4_readiness_body',
    actionHintKey: 'step_p4_readiness_action',
    roleTipKey: 'step_p4_readiness_role',
  },
  {
    id: 'p4-catalogue-handoff',
    order: 22,
    stage: 'phase4',
    phaseNumber: 4,
    routePath: NIDHI_CUSTOMER_COMPANY_SETUP_PATH,
    query: { phase: '4', tab: 'catalogue' },
    anchorSelector: '.nidhi-setup-shell',
    fallbackRole: 'Product Maker / Checker',
    audiences: ['maker', 'checker'],
    icon: 'inventory_2',
    titleKey: 'step_p4_catalogue_handoff_title',
    bodyKey: 'step_p4_catalogue_handoff_body',
    actionHintKey: 'step_p4_catalogue_handoff_action',
    roleTipKey: 'step_p4_catalogue_handoff_role',
  },
  {
    id: 'p4-deposit-schemes',
    order: 23,
    stage: 'phase4',
    phaseNumber: 4,
    routePath: NIDHI_CUSTOMER_DEPOSITS_PATH,
    query: { tab: 'schemes' },
    anchorSelector: '.nidhi-tabs',
    fallbackRole: 'Product Maker / Checker',
    audiences: ['maker', 'checker'],
    icon: 'savings',
    titleKey: 'step_p4_deposit_schemes_title',
    bodyKey: 'step_p4_deposit_schemes_body',
    actionHintKey: 'step_p4_deposit_schemes_action',
    roleTipKey: 'step_p4_deposit_schemes_role',
  },
  {
    id: 'p4-lending-schemes',
    order: 24,
    stage: 'phase4',
    phaseNumber: 4,
    routePath: NIDHI_CUSTOMER_LENDING_PATH,
    query: {},
    anchorSelector: '.nidhi-tabs',
    fallbackRole: 'Lending Maker / Checker',
    audiences: ['maker', 'checker'],
    icon: 'account_balance_wallet',
    titleKey: 'step_p4_lending_schemes_title',
    bodyKey: 'step_p4_lending_schemes_body',
    actionHintKey: 'step_p4_lending_schemes_action',
    roleTipKey: 'step_p4_lending_schemes_role',
  },

  // Stage 5 — Phase 5 (Ch 14): Operational Readiness & Release Control
  {
    id: 'p5-readiness-gates',
    order: 25,
    stage: 'phase5_readiness',
    phaseNumber: 5,
    routePath: NIDHI_CUSTOMER_COMPANY_SETUP_PATH,
    query: { phase: '5', tab: 'readiness' },
    anchorSelector: '.nidhi-phase5-root',
    fallbackRole: 'Admin / Release Owner',
    audiences: ['superadmin', 'checker', 'viewer'],
    icon: 'checklist',
    titleKey: 'step_p5_readiness_gates_title',
    bodyKey: 'step_p5_readiness_gates_body',
    actionHintKey: 'step_p5_readiness_gates_action',
    roleTipKey: 'step_p5_readiness_gates_role',
  },
  {
    id: 'p5-evidence-blockers',
    order: 26,
    stage: 'phase5_readiness',
    phaseNumber: 5,
    routePath: NIDHI_CUSTOMER_COMPANY_SETUP_PATH,
    query: { phase: '5', tab: 'blockers' },
    anchorSelector: '.nidhi-phase5-root',
    fallbackRole: 'Compliance / Admin',
    audiences: ['superadmin', 'maker', 'checker'],
    icon: 'report_problem',
    titleKey: 'step_p5_evidence_blockers_title',
    bodyKey: 'step_p5_evidence_blockers_body',
    actionHintKey: 'step_p5_evidence_blockers_action',
    roleTipKey: 'step_p5_evidence_blockers_role',
  },
  {
    id: 'p5-release-manifest',
    order: 27,
    stage: 'phase5_readiness',
    phaseNumber: 5,
    routePath: NIDHI_CUSTOMER_COMPANY_SETUP_PATH,
    query: { phase: '5', tab: 'release' },
    anchorSelector: '.nidhi-phase5-root',
    fallbackRole: 'Release Owner',
    audiences: ['superadmin', 'checker'],
    icon: 'rocket_launch',
    titleKey: 'step_p5_release_manifest_title',
    bodyKey: 'step_p5_release_manifest_body',
    actionHintKey: 'step_p5_release_manifest_action',
    roleTipKey: 'step_p5_release_manifest_role',
  },
  {
    id: 'p5-uat-support',
    order: 28,
    stage: 'phase5_readiness',
    phaseNumber: 5,
    routePath: NIDHI_CUSTOMER_COMPANY_SETUP_PATH,
    query: { phase: '5', tab: 'uat' },
    anchorSelector: '.nidhi-phase5-root',
    fallbackRole: 'QA / Support',
    audiences: ['superadmin', 'maker', 'checker'],
    icon: 'support_agent',
    titleKey: 'step_p5_uat_support_title',
    bodyKey: 'step_p5_uat_support_body',
    actionHintKey: 'step_p5_uat_support_action',
    roleTipKey: 'step_p5_uat_support_role',
  },

  // Stage 6 — Phase 5 (Ch 15): Daily Member Operations & End-to-End Verification
  {
    id: 'ops-members-kyc',
    order: 29,
    stage: 'phase5_ops',
    phaseNumber: 5,
    routePath: NIDHI_CUSTOMER_MEMBERS_PATH,
    query: {},
    anchorSelector: '.nidhi-tabs',
    fallbackRole: 'Maker / Checker',
    audiences: ['maker', 'checker'],
    icon: 'groups',
    titleKey: 'step_ops_members_kyc_title',
    bodyKey: 'step_ops_members_kyc_body',
    actionHintKey: 'step_ops_members_kyc_action',
    roleTipKey: 'step_ops_members_kyc_role',
  },
  {
    id: 'ops-shares',
    order: 30,
    stage: 'phase5_ops',
    phaseNumber: 5,
    routePath: NIDHI_CUSTOMER_SHARES_PATH,
    query: {},
    anchorSelector: '.nidhi-tabs',
    fallbackRole: 'Maker / Checker',
    audiences: ['maker', 'checker'],
    icon: 'pie_chart',
    titleKey: 'step_ops_shares_title',
    bodyKey: 'step_ops_shares_body',
    actionHintKey: 'step_ops_shares_action',
    roleTipKey: 'step_ops_shares_role',
  },
  {
    id: 'ops-deposits',
    order: 31,
    stage: 'phase5_ops',
    phaseNumber: 5,
    routePath: NIDHI_CUSTOMER_DEPOSITS_PATH,
    query: {},
    anchorSelector: '.nidhi-tabs',
    fallbackRole: 'Maker / Checker',
    audiences: ['maker', 'checker'],
    icon: 'savings',
    titleKey: 'step_ops_deposits_title',
    bodyKey: 'step_ops_deposits_body',
    actionHintKey: 'step_ops_deposits_action',
    roleTipKey: 'step_ops_deposits_role',
  },
  {
    id: 'ops-lending-collections',
    order: 32,
    stage: 'phase5_ops',
    phaseNumber: 5,
    routePath: NIDHI_CUSTOMER_COLLECTIONS_PATH,
    query: {},
    anchorSelector: '.nidhi-tabs',
    fallbackRole: 'Maker / Teller',
    audiences: ['maker', 'teller'],
    informational: true,
    icon: 'receipt_long',
    titleKey: 'step_ops_lending_collections_title',
    bodyKey: 'step_ops_lending_collections_body',
    actionHintKey: 'step_ops_lending_collections_action',
    roleTipKey: 'step_ops_lending_collections_role',
  },
  {
    id: 'ops-teller-accounting',
    order: 33,
    stage: 'phase5_ops',
    phaseNumber: 5,
    routePath: NIDHI_CUSTOMER_TELLER_PATH,
    query: {},
    anchorSelector: '.nidhi-tabs',
    fallbackRole: 'Teller / Accountant',
    audiences: ['teller', 'checker'],
    icon: 'point_of_sale',
    titleKey: 'step_ops_teller_accounting_title',
    bodyKey: 'step_ops_teller_accounting_body',
    actionHintKey: 'step_ops_teller_accounting_action',
    roleTipKey: 'step_ops_teller_accounting_role',
  },
  {
    id: 'ops-verify-sandbox',
    order: 34,
    stage: 'phase5_ops',
    phaseNumber: 5,
    routePath: NIDHI_CUSTOMER_SANDBOX_PATH,
    query: {},
    anchorSelector: '.nidhi-page-header',
    fallbackRole: 'QA / Auditor',
    audiences: ['superadmin', 'maker', 'checker', 'viewer'],
    sandboxOnly: true,
    informational: true,
    icon: 'science',
    titleKey: 'step_ops_verify_sandbox_title',
    bodyKey: 'step_ops_verify_sandbox_body',
    actionHintKey: 'step_ops_verify_sandbox_action',
    roleTipKey: 'step_ops_verify_sandbox_role',
  },
  {
    id: 'ops-accounting-audit',
    order: 35,
    stage: 'phase5_ops',
    phaseNumber: 5,
    routePath: NIDHI_CUSTOMER_ACCOUNTING_PATH,
    query: {},
    anchorSelector: '.nidhi-tabs',
    fallbackRole: 'Accountant / Auditor',
    audiences: ['superadmin', 'checker', 'teller', 'viewer'],
    informational: true,
    icon: 'account_balance',
    titleKey: 'step_ops_accounting_audit_title',
    bodyKey: 'step_ops_accounting_audit_body',
    actionHintKey: 'step_ops_accounting_audit_action',
    roleTipKey: 'step_ops_accounting_audit_role',
  },
] as const;

export function getTourStepsForEnvironment(productionFinancialExecution: boolean): TourStepDef[] {
  return NIDHI_SETUP_TOUR_STEPS.filter((step) => !(productionFinancialExecution && step.sandboxOnly));
}

export function getTourStepDetailKeys(step: Pick<TourStepDef, 'titleKey'>): {
  whereKey: string;
  stepsKey: string;
  errorKey: string;
  finishKey: string;
} {
  const base = step.titleKey.replace(/_title$/, '');
  return {
    whereKey: `${base}_where`,
    stepsKey: `${base}_steps`,
    errorKey: `${base}_error`,
    finishKey: `${base}_finish`,
  };
}

export function resolveTourRoleProfiles(
  role: string,
  financialAuthority: { reviewer: 'maker' | 'checker' | null; teller: boolean },
  isReadOnlyViewer: boolean,
): TourUserRoleProfile[] {
  if (isReadOnlyViewer) return ['viewer'];
  const profiles: TourUserRoleProfile[] = [];
  if (role === 'superadmin') profiles.push('superadmin');
  if (financialAuthority.reviewer === 'maker') profiles.push('maker');
  if (financialAuthority.reviewer === 'checker') profiles.push('checker');
  if (financialAuthority.teller) profiles.push('teller');
  if (profiles.length === 0) {
    profiles.push(role === 'admin' ? 'admin' : 'viewer');
  }
  return profiles;
}

export function getTourStepsForRole(
  productionFinancialExecution: boolean,
  roleProfiles: readonly TourUserRoleProfile[],
  scope: TourRoleScope = 'role',
): TourStepDef[] {
  const isSuperadmin = roleProfiles.includes('superadmin');
  const activeSet = new Set<string>(roleProfiles);

  return NIDHI_SETUP_TOUR_STEPS.filter((step) => {
    if (productionFinancialExecution && step.sandboxOnly) return false;
    if (step.requiresSuperadmin && !isSuperadmin) return false;
    if (scope === 'all') return true;
    return step.audiences.some((aud) => aud === 'all' || activeSet.has(aud));
  });
}

export function buildTourSettingKey(userId: string, branchId: string): string {
  return `${NIDHI_TOUR_SETTING_GROUP}:${userId}:${branchId}`;
}

export function createDefaultPersistedTourState(firstStepId = 'boot-dashboard'): PersistedTourState {
  return {
    version: NIDHI_TOUR_VERSION,
    active: false,
    minimized: false,
    dismissedBanner: false,
    currentStepId: firstStepId,
    visitedStepIds: [],
    updatedAt: new Date(0).toISOString(),
  };
}

export function buildTourStepHref(step: TourStepDef, scopeQuery?: string): string {
  const params = new URLSearchParams();
  if (scopeQuery) {
    const clean = scopeQuery.startsWith('?') ? scopeQuery.slice(1) : scopeQuery;
    const scopeParams = new URLSearchParams(clean);
    scopeParams.forEach((value, key) => {
      params.set(key, value);
    });
  }
  for (const [key, value] of Object.entries(step.query)) {
    params.set(key, value);
  }
  const qs = params.toString();
  return qs ? `${step.routePath}?${qs}` : step.routePath;
}

/**
 * Pure server-side rollup helper (`STABLE-8`).
 * Never derives `completed` from `visited` — only from verified backend status.
 */
export function computeTourRollup(
  steps: readonly TourStepDef[],
  progressRows: readonly TourStepProgress[],
): {
  stages: TourStageProgress[];
  overallCompleted: number;
  overallRequired: number;
  nextRecommendedStepId: string | null;
} {
  const byId = new Map(progressRows.map((row) => [row.id, row]));
  const stages: TourStageProgress[] = NIDHI_SETUP_TOUR_STAGES.map((stage) => {
    const stageSteps = steps.filter((s) => s.stage === stage.id);
    const requiredSteps = stageSteps.filter((s) => !s.informational);
    const completedCount = requiredSteps.filter((s) => byId.get(s.id)?.status === 'completed').length;
    return {
      id: stage.id,
      completedCount,
      totalRequired: requiredSteps.length,
      totalSteps: stageSteps.length,
    };
  });

  const requiredAll = steps.filter((s) => !s.informational);
  const overallCompleted = requiredAll.filter((s) => byId.get(s.id)?.status === 'completed').length;
  const firstIncomplete = requiredAll.find((s) => byId.get(s.id)?.status !== 'completed') ?? null;

  return {
    stages,
    overallCompleted,
    overallRequired: requiredAll.length,
    nextRecommendedStepId: firstIncomplete?.id ?? null,
  };
}
