-- Phase 3: Financial Policies & Configuration (Deposit Policy Extensions, Tax Policies/Events/Remittances/Adjustments, Closure Policies, Disclosures & Member Acceptances)

ALTER TABLE `nidhi_deposit_limits`
  ADD COLUMN `active_policy_revision_id` VARCHAR(128) NULL,
  ADD COLUMN `branch_allocations` JSON NULL,
  ADD COLUMN `company_exposure_include_pending` BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE `nidhi_deposit_policy_revisions`
  ADD COLUMN `minimum_savings_months` INTEGER NULL,
  ADD COLUMN `savings_max_rate` DECIMAL(9, 6) NULL,
  ADD COLUMN `company_exposure_include_pending` BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN `external_rate_source_ref` VARCHAR(128) NULL,
  ADD COLUMN `statutory_bundle_id` VARCHAR(128) NULL,
  ADD COLUMN `approved_nof_snapshot` DECIMAL(18, 2) NULL,
  ADD COLUMN `mortgage_linked_rd_exception_ref` VARCHAR(128) NULL;

ALTER TABLE `nidhi_withholding_policies`
  ADD COLUMN `branch_id` VARCHAR(191) NULL,
  ADD COLUMN `revision_number` INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN `status` VARCHAR(32) NOT NULL DEFAULT 'SUBMITTED',
  ADD COLUMN `tax_regime` VARCHAR(32) NOT NULL DEFAULT 'ITA_1961',
  ADD COLUMN `statutory_section_ref` VARCHAR(128) NULL,
  ADD COLUMN `tax_year_code` VARCHAR(32) NULL,
  ADD COLUMN `payee_category` VARCHAR(48) NOT NULL DEFAULT 'RESIDENT_INDIVIDUAL',
  ADD COLUMN `product_scopes_json` JSON NULL,
  ADD COLUMN `trigger_event` VARCHAR(48) NOT NULL DEFAULT 'EARLIER_OF_CREDIT_OR_PAYMENT',
  ADD COLUMN `threshold_mode` VARCHAR(32) NOT NULL DEFAULT 'FULL_BASE_ON_CROSSING',
  ADD COLUMN `aggregation_scope` VARCHAR(32) NOT NULL DEFAULT 'COMPANY_PAN_TAX_YEAR',
  ADD COLUMN `surcharge_cess_pct` DECIMAL(9, 6) NOT NULL DEFAULT 0.000000,
  ADD COLUMN `rounding_mode` VARCHAR(16) NOT NULL DEFAULT 'HALF_UP',
  ADD COLUMN `is_synthetic_no_withholding` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `ca_evidence_ref` VARCHAR(191) NULL,
  ADD COLUMN `return_reason` VARCHAR(500) NULL,
  ADD COLUMN `workflow_request_id` VARCHAR(128) NULL,
  ADD COLUMN `supersedes_id` VARCHAR(128) NULL,
  ADD COLUMN `submitted_at` DATETIME(3) NULL,
  ADD COLUMN `reviewed_at` DATETIME(3) NULL;

CREATE TABLE `nidhi_tax_exemption_declarations` (
  `id` VARCHAR(128) NOT NULL,
  `tenant_id` VARCHAR(191) NOT NULL,
  `app_type` VARCHAR(32) NOT NULL,
  `branch_id` VARCHAR(191) NOT NULL,
  `member_profile_id` VARCHAR(128) NOT NULL,
  `pan_digest` CHAR(64) NOT NULL,
  `declaration_type` VARCHAR(32) NOT NULL,
  `certificate_number` VARCHAR(64) NOT NULL,
  `tax_year_code` VARCHAR(32) NOT NULL,
  `valid_from` DATE NOT NULL,
  `valid_until` DATE NOT NULL,
  `amount_limit` DECIMAL(18, 2) NOT NULL,
  `utilized_amount` DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
  `reduced_rate_pct` DECIMAL(9, 6) NOT NULL DEFAULT 0.000000,
  `status` VARCHAR(32) NOT NULL DEFAULT 'SUBMITTED',
  `evidence_artifact_id` VARCHAR(128) NULL,
  `evidence_hash` CHAR(64) NOT NULL,
  `return_reason` VARCHAR(500) NULL,
  `maker_id` VARCHAR(191) NOT NULL,
  `checker_id` VARCHAR(191) NULL,
  `approved_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,
  UNIQUE INDEX `nidhi_tax_decl_cert_key` (`tenant_id`, `app_type`, `certificate_number`, `tax_year_code`),
  INDEX `nidhi_tax_decl_member_idx` (`tenant_id`, `app_type`, `member_profile_id`, `tax_year_code`, `status`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `nidhi_tax_taxable_events` (
  `id` VARCHAR(128) NOT NULL,
  `tenant_id` VARCHAR(191) NOT NULL,
  `app_type` VARCHAR(32) NOT NULL,
  `branch_id` VARCHAR(191) NOT NULL,
  `member_profile_id` VARCHAR(128) NOT NULL,
  `pan_digest` CHAR(64) NULL,
  `account_id` VARCHAR(128) NULL,
  `source_event_type` VARCHAR(32) NOT NULL,
  `source_event_id` VARCHAR(128) NOT NULL,
  `trigger_date` DATE NOT NULL,
  `tax_year_code` VARCHAR(32) NOT NULL,
  `tax_regime` VARCHAR(32) NOT NULL,
  `statutory_section_ref` VARCHAR(128) NOT NULL,
  `withholding_policy_id` VARCHAR(128) NOT NULL,
  `declaration_id` VARCHAR(128) NULL,
  `prior_cumulative_gross` DECIMAL(18, 2) NOT NULL,
  `prior_cumulative_tax` DECIMAL(18, 2) NOT NULL,
  `gross_interest` DECIMAL(18, 2) NOT NULL,
  `applicable_rate_pct` DECIMAL(9, 6) NOT NULL,
  `tax_deducted` DECIMAL(18, 2) NOT NULL,
  `net_interest` DECIMAL(18, 2) NOT NULL,
  `financial_event_id` VARCHAR(128) NULL,
  `parent_taxable_event_id` VARCHAR(128) NULL,
  `event_status` VARCHAR(32) NOT NULL DEFAULT 'BOOKED',
  `trace_json` JSON NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `nidhi_tax_event_source_key` (`tenant_id`, `app_type`, `source_event_type`, `source_event_id`),
  INDEX `nidhi_tax_event_agg_idx` (`tenant_id`, `app_type`, `member_profile_id`, `tax_year_code`, `trigger_date`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `nidhi_tax_remittances` (
  `id` VARCHAR(128) NOT NULL,
  `tenant_id` VARCHAR(191) NOT NULL,
  `app_type` VARCHAR(32) NOT NULL,
  `branch_id` VARCHAR(191) NOT NULL,
  `remittance_ref` VARCHAR(64) NOT NULL,
  `challan_ref` VARCHAR(64) NOT NULL,
  `tax_year_code` VARCHAR(32) NOT NULL,
  `tax_regime` VARCHAR(32) NOT NULL,
  `remittance_date` DATE NOT NULL,
  `amount` DECIMAL(18, 2) NOT NULL,
  `status` VARCHAR(32) NOT NULL DEFAULT 'SUBMITTED',
  `bank_statement_ref` VARCHAR(128) NULL,
  `financial_event_id` VARCHAR(128) NULL,
  `evidence_hash` CHAR(64) NOT NULL,
  `maker_id` VARCHAR(191) NOT NULL,
  `checker_id` VARCHAR(191) NULL,
  `approved_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `nidhi_tax_remittances_financial_event_id_key` (`financial_event_id`),
  UNIQUE INDEX `nidhi_tax_remit_challan_key` (`tenant_id`, `app_type`, `challan_ref`),
  UNIQUE INDEX `nidhi_tax_remit_ref_key` (`tenant_id`, `app_type`, `branch_id`, `remittance_ref`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `nidhi_tax_adjustments` (
  `id` VARCHAR(128) NOT NULL,
  `tenant_id` VARCHAR(191) NOT NULL,
  `app_type` VARCHAR(32) NOT NULL,
  `branch_id` VARCHAR(191) NOT NULL,
  `adjustment_ref` VARCHAR(64) NOT NULL,
  `original_tax_event_id` VARCHAR(128) NOT NULL,
  `tax_year_code` VARCHAR(32) NOT NULL,
  `tax_regime` VARCHAR(32) NOT NULL,
  `delta_tax_amount` DECIMAL(18, 2) NOT NULL,
  `reason` VARCHAR(300) NOT NULL,
  `status` VARCHAR(32) NOT NULL DEFAULT 'SUBMITTED',
  `financial_event_id` VARCHAR(128) NULL,
  `evidence_hash` CHAR(64) NOT NULL,
  `maker_id` VARCHAR(191) NOT NULL,
  `checker_id` VARCHAR(191) NULL,
  `approved_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `nidhi_tax_adjustments_financial_event_id_key` (`financial_event_id`),
  UNIQUE INDEX `nidhi_tax_adj_ref_key` (`tenant_id`, `app_type`, `branch_id`, `adjustment_ref`),
  INDEX `nidhi_tax_adj_orig_idx` (`tenant_id`, `app_type`, `original_tax_event_id`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `nidhi_closure_policies` (
  `id` VARCHAR(128) NOT NULL,
  `tenant_id` VARCHAR(191) NOT NULL,
  `app_type` VARCHAR(32) NOT NULL,
  `branch_id` VARCHAR(191) NOT NULL,
  `policy_code` VARCHAR(64) NOT NULL,
  `deposit_kind` VARCHAR(8) NOT NULL,
  `revision_number` INTEGER NOT NULL DEFAULT 1,
  `status` VARCHAR(32) NOT NULL DEFAULT 'DRAFT',
  `effective_from` DATE NOT NULL,
  `effective_to` DATE NOT NULL,
  `source_clause_ref` VARCHAR(128) NOT NULL,
  `month_convention` VARCHAR(32) NOT NULL DEFAULT 'EXACT_CALENDAR_MONTH',
  `min_lock_in_months` INTEGER NOT NULL,
  `no_interest_before_months` INTEGER NOT NULL,
  `penalty_rate_reduction_pct` DECIMAL(9, 6) NOT NULL,
  `elapsed_rate_schedule_json` JSON NOT NULL,
  `prior_interest_recovery_mode` VARCHAR(48) NOT NULL DEFAULT 'HOLD_FOR_REVIEW',
  `deceased_claim_policy_json` JSON NOT NULL,
  `maturity_policy_json` JSON NOT NULL,
  `workbook_reference_notes` VARCHAR(500) NULL,
  `return_reason` VARCHAR(500) NULL,
  `workflow_request_id` VARCHAR(128) NULL,
  `supersedes_id` VARCHAR(128) NULL,
  `evidence_hash` CHAR(64) NOT NULL,
  `maker_id` VARCHAR(191) NOT NULL,
  `checker_id` VARCHAR(191) NULL,
  `submitted_at` DATETIME(3) NULL,
  `reviewed_at` DATETIME(3) NULL,
  `approved_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,
  UNIQUE INDEX `nidhi_closure_policy_rev_key` (`tenant_id`, `app_type`, `policy_code`, `revision_number`),
  INDEX `nidhi_closure_policy_eff_idx` (`tenant_id`, `app_type`, `deposit_kind`, `status`, `effective_from`, `effective_to`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `nidhi_disclosure_templates` (
  `id` VARCHAR(128) NOT NULL,
  `tenant_id` VARCHAR(191) NOT NULL,
  `app_type` VARCHAR(32) NOT NULL,
  `branch_id` VARCHAR(191) NOT NULL,
  `template_code` VARCHAR(64) NOT NULL,
  `category` VARCHAR(32) NOT NULL,
  `deposit_kind` VARCHAR(8) NOT NULL,
  `language` VARCHAR(8) NOT NULL,
  `revision_number` INTEGER NOT NULL DEFAULT 1,
  `status` VARCHAR(32) NOT NULL DEFAULT 'DRAFT',
  `effective_from` DATE NOT NULL,
  `effective_to` DATE NOT NULL,
  `title` VARCHAR(191) NOT NULL,
  `regulatory_clause_refs_json` JSON NOT NULL,
  `required_notices_json` JSON NOT NULL,
  `body_markdown` TEXT NOT NULL,
  `merge_fields_json` JSON NOT NULL,
  `signatory_rule` VARCHAR(48) NOT NULL DEFAULT 'SANDBOX_STAFF_ATTESTATION',
  `translation_reviewed_by` VARCHAR(128) NULL,
  `translation_reviewed_at` DATETIME(3) NULL,
  `fallback_policy` VARCHAR(40) NOT NULL DEFAULT 'EXPLICIT_CONFIRMED_FALLBACK',
  `return_reason` VARCHAR(500) NULL,
  `workflow_request_id` VARCHAR(128) NULL,
  `supersedes_id` VARCHAR(128) NULL,
  `evidence_hash` CHAR(64) NOT NULL,
  `maker_id` VARCHAR(191) NOT NULL,
  `checker_id` VARCHAR(191) NULL,
  `submitted_at` DATETIME(3) NULL,
  `reviewed_at` DATETIME(3) NULL,
  `approved_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,
  UNIQUE INDEX `nidhi_disc_tpl_rev_key` (`tenant_id`, `app_type`, `template_code`, `language`, `revision_number`),
  INDEX `nidhi_disc_tpl_cat_idx` (`tenant_id`, `app_type`, `category`, `deposit_kind`, `language`, `status`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `nidhi_member_document_acceptances` (
  `id` VARCHAR(128) NOT NULL,
  `tenant_id` VARCHAR(191) NOT NULL,
  `app_type` VARCHAR(32) NOT NULL,
  `branch_id` VARCHAR(191) NOT NULL,
  `application_key` VARCHAR(128) NOT NULL,
  `account_id` VARCHAR(128) NULL,
  `member_profile_id` VARCHAR(128) NOT NULL,
  `template_revision_id` VARCHAR(128) NOT NULL,
  `language` VARCHAR(8) NOT NULL,
  `fallback_confirmed` BOOLEAN NOT NULL DEFAULT false,
  `quote_hash` CHAR(64) NOT NULL,
  `rendered_document_text` TEXT NOT NULL,
  `rendered_digest` CHAR(64) NOT NULL,
  `consent_method` VARCHAR(32) NOT NULL DEFAULT 'IN_PERSON_SIGNED',
  `evidence_artifact_id` VARCHAR(128) NULL,
  `status` VARCHAR(24) NOT NULL DEFAULT 'VALID',
  `accepted_by_actor_id` VARCHAR(191) NOT NULL,
  `accepted_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `nidhi_mem_doc_acc_key` (`tenant_id`, `app_type`, `branch_id`, `application_key`, `quote_hash`, `rendered_digest`),
  INDEX `nidhi_mem_doc_acc_idx` (`tenant_id`, `app_type`, `branch_id`, `member_profile_id`, `status`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

DROP TRIGGER IF EXISTS `nidhi_withholding_policy_no_update`;
CREATE TRIGGER `nidhi_withholding_policy_no_update` BEFORE UPDATE ON `nidhi_withholding_policies` FOR EACH ROW
BEGIN
  IF OLD.`approved_at` IS NOT NULL THEN
    IF NOT (
      OLD.`id` <=> NEW.`id` AND OLD.`tenant_id` <=> NEW.`tenant_id` AND OLD.`app_type` <=> NEW.`app_type` AND
      OLD.`policy_code` <=> NEW.`policy_code` AND OLD.`legislation_ref` <=> NEW.`legislation_ref` AND
      OLD.`tax_regime` <=> NEW.`tax_regime` AND OLD.`residency_type` <=> NEW.`residency_type` AND
      OLD.`payee_category` <=> NEW.`payee_category` AND OLD.`threshold_amount` <=> NEW.`threshold_amount` AND
      OLD.`rate_pct` <=> NEW.`rate_pct` AND OLD.`missing_pan_rate_pct` <=> NEW.`missing_pan_rate_pct` AND
      OLD.`applies_from` <=> NEW.`applies_from` AND OLD.`applies_until` <=> NEW.`applies_until` AND
      OLD.`maker_id` <=> NEW.`maker_id` AND OLD.`checker_id` <=> NEW.`checker_id` AND OLD.`approved_at` <=> NEW.`approved_at`
    ) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_WITHHOLDING_POLICY';
    END IF;
  ELSEIF OLD.`status` IN ('SUBMITTED', 'REJECTED') AND NEW.`approved_at` IS NOT NULL THEN
    IF NEW.`checker_id` IS NULL OR NEW.`checker_id` = OLD.`maker_id` THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'NIDHI_POLICY_SELF_APPROVAL_DENIED';
    END IF;
  END IF;
END;

DROP TRIGGER IF EXISTS `nidhi_tax_event_no_update`;
CREATE TRIGGER `nidhi_tax_event_no_update` BEFORE UPDATE ON `nidhi_tax_taxable_events` FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_TAX_EVENT';
END;

DROP TRIGGER IF EXISTS `nidhi_tax_event_no_delete`;
CREATE TRIGGER `nidhi_tax_event_no_delete` BEFORE DELETE ON `nidhi_tax_taxable_events` FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_TAX_EVENT';
END;

DROP TRIGGER IF EXISTS `nidhi_tax_adj_no_update`;
CREATE TRIGGER `nidhi_tax_adj_no_update` BEFORE UPDATE ON `nidhi_tax_adjustments` FOR EACH ROW
BEGIN
  IF OLD.`approved_at` IS NOT NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_TAX_ADJUSTMENT';
  END IF;
END;

DROP TRIGGER IF EXISTS `nidhi_closure_policy_no_update`;
CREATE TRIGGER `nidhi_closure_policy_no_update` BEFORE UPDATE ON `nidhi_closure_policies` FOR EACH ROW
BEGIN
  IF OLD.`approved_at` IS NOT NULL THEN
    IF NOT (
      OLD.`id` <=> NEW.`id` AND OLD.`tenant_id` <=> NEW.`tenant_id` AND OLD.`app_type` <=> NEW.`app_type` AND
      OLD.`policy_code` <=> NEW.`policy_code` AND OLD.`deposit_kind` <=> NEW.`deposit_kind` AND
      OLD.`revision_number` <=> NEW.`revision_number` AND OLD.`effective_from` <=> NEW.`effective_from` AND
      OLD.`effective_to` <=> NEW.`effective_to` AND OLD.`min_lock_in_months` <=> NEW.`min_lock_in_months` AND
      OLD.`no_interest_before_months` <=> NEW.`no_interest_before_months` AND
      OLD.`penalty_rate_reduction_pct` <=> NEW.`penalty_rate_reduction_pct` AND
      OLD.`maker_id` <=> NEW.`maker_id` AND OLD.`checker_id` <=> NEW.`checker_id` AND OLD.`approved_at` <=> NEW.`approved_at`
    ) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_CLOSURE_POLICY';
    END IF;
  ELSEIF NEW.`approved_at` IS NOT NULL AND (NEW.`checker_id` IS NULL OR NEW.`checker_id` = OLD.`maker_id`) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'NIDHI_POLICY_SELF_APPROVAL_DENIED';
  END IF;
END;

DROP TRIGGER IF EXISTS `nidhi_disclosure_tpl_no_update`;
CREATE TRIGGER `nidhi_disclosure_tpl_no_update` BEFORE UPDATE ON `nidhi_disclosure_templates` FOR EACH ROW
BEGIN
  IF OLD.`approved_at` IS NOT NULL THEN
    IF NOT (
      OLD.`id` <=> NEW.`id` AND OLD.`tenant_id` <=> NEW.`tenant_id` AND OLD.`app_type` <=> NEW.`app_type` AND
      OLD.`template_code` <=> NEW.`template_code` AND OLD.`category` <=> NEW.`category` AND
      OLD.`language` <=> NEW.`language` AND OLD.`revision_number` <=> NEW.`revision_number` AND
      OLD.`body_markdown` <=> NEW.`body_markdown` AND OLD.`effective_from` <=> NEW.`effective_from` AND
      OLD.`effective_to` <=> NEW.`effective_to` AND OLD.`maker_id` <=> NEW.`maker_id` AND
      OLD.`checker_id` <=> NEW.`checker_id` AND OLD.`approved_at` <=> NEW.`approved_at`
    ) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_DISCLOSURE_TEMPLATE';
    END IF;
  ELSEIF NEW.`approved_at` IS NOT NULL AND (NEW.`checker_id` IS NULL OR NEW.`checker_id` = OLD.`maker_id`) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'NIDHI_POLICY_SELF_APPROVAL_DENIED';
  END IF;
END;

DROP TRIGGER IF EXISTS `nidhi_mem_doc_acc_no_delete`;
CREATE TRIGGER `nidhi_mem_doc_acc_no_delete` BEFORE DELETE ON `nidhi_member_document_acceptances` FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_MEMBER_ACCEPTANCE';
END;
