-- Phase 2: Company Operational Infrastructure (Branches, Limits, COA Mappings, Opening Balances, Share Terms Extensions)

ALTER TABLE `branches`
  ADD COLUMN `is_registered_office` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `operational_state` VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
  ADD COLUMN `district` VARCHAR(80) NULL,
  ADD COLUMN `state` VARCHAR(80) NULL,
  ADD COLUMN `pincode` VARCHAR(16) NULL,
  ADD COLUMN `effective_from` DATE NULL;

ALTER TABLE `nidhi_share_terms`
  ADD COLUMN `effective_to` DATE NULL,
  ADD COLUMN `aoa_reference` VARCHAR(160) NULL,
  ADD COLUMN `issue_fee_per_share` DECIMAL(18, 2) NOT NULL DEFAULT 0.00;

CREATE TABLE `nidhi_branch_governance_revisions` (
  `id` VARCHAR(128) NOT NULL,
  `tenant_id` VARCHAR(191) NOT NULL,
  `app_type` VARCHAR(32) NOT NULL,
  `branch_id` VARCHAR(191) NOT NULL,
  `revision_number` INTEGER NOT NULL DEFAULT 1,
  `action_kind` VARCHAR(32) NOT NULL,
  `proposed_state` VARCHAR(32) NOT NULL,
  `is_registered_office` BOOLEAN NOT NULL DEFAULT false,
  `branch_code` VARCHAR(32) NOT NULL,
  `branch_name` VARCHAR(120) NOT NULL,
  `state` VARCHAR(80) NOT NULL,
  `district` VARCHAR(80) NOT NULL,
  `address` VARCHAR(240) NOT NULL,
  `pincode` VARCHAR(16) NULL,
  `profitable_three_years` BOOLEAN NOT NULL DEFAULT false,
  `filings_current` BOOLEAN NOT NULL DEFAULT false,
  `filing_ref` VARCHAR(120) NULL,
  `rd_permission_required` BOOLEAN NOT NULL DEFAULT false,
  `rd_permission_ref` VARCHAR(120) NULL,
  `rd_permission_evidence_id` VARCHAR(128) NULL,
  `intimation_ref` VARCHAR(120) NULL,
  `intimation_due_at` DATE NULL,
  `intimation_filed_at` DATE NULL,
  `target_servicing_branch_id` VARCHAR(191) NULL,
  `closure_plan_json` JSON NULL,
  `effective_from` DATE NOT NULL,
  `approval_status` VARCHAR(24) NOT NULL DEFAULT 'DRAFT',
  `evaluation_status` VARCHAR(24) NOT NULL DEFAULT 'NOT_EVALUATED',
  `evaluation_reasons_json` JSON NULL,
  `evidence_hash` CHAR(64) NOT NULL,
  `evidence_artifact_ids` JSON NULL,
  `maker_id` VARCHAR(191) NOT NULL,
  `checker_id` VARCHAR(191) NULL,
  `review_notes` VARCHAR(500) NULL,
  `return_reason` VARCHAR(500) NULL,
  `submitted_at` DATETIME(3) NULL,
  `approved_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,
  UNIQUE INDEX `nidhi_br_gov_rev_key` (`tenant_id`, `app_type`, `branch_id`, `revision_number`),
  INDEX `nidhi_br_gov_status_idx` (`tenant_id`, `app_type`, `approval_status`, `effective_from`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `nidhi_branch_limit_revisions` (
  `id` VARCHAR(128) NOT NULL,
  `tenant_id` VARCHAR(191) NOT NULL,
  `app_type` VARCHAR(32) NOT NULL,
  `branch_id` VARCHAR(191) NOT NULL,
  `revision_number` INTEGER NOT NULL DEFAULT 1,
  `operation_kind` VARCHAR(48) NOT NULL,
  `channel` VARCHAR(24) NOT NULL,
  `amount_basis` VARCHAR(24) NOT NULL DEFAULT 'PRINCIPAL',
  `currency` VARCHAR(8) NOT NULL DEFAULT 'INR',
  `per_txn_cap` DECIMAL(18, 2) NOT NULL,
  `daily_cumulative_cap` DECIMAL(18, 2) NOT NULL,
  `effective_from` DATE NOT NULL,
  `effective_to` DATE NULL,
  `approval_status` VARCHAR(24) NOT NULL DEFAULT 'DRAFT',
  `reason` VARCHAR(300) NOT NULL,
  `evidence_hash` CHAR(64) NOT NULL,
  `maker_id` VARCHAR(191) NOT NULL,
  `checker_id` VARCHAR(191) NULL,
  `review_notes` VARCHAR(500) NULL,
  `approved_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,
  UNIQUE INDEX `nidhi_br_lim_rev_key` (`tenant_id`, `app_type`, `branch_id`, `operation_kind`, `channel`, `revision_number`),
  INDEX `nidhi_br_lim_eff_idx` (`tenant_id`, `app_type`, `branch_id`, `approval_status`, `effective_from`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `nidhi_branch_limit_reservations` (
  `id` VARCHAR(128) NOT NULL,
  `tenant_id` VARCHAR(191) NOT NULL,
  `app_type` VARCHAR(32) NOT NULL,
  `branch_id` VARCHAR(191) NOT NULL,
  `business_date` DATE NOT NULL,
  `operation_kind` VARCHAR(48) NOT NULL,
  `channel` VARCHAR(24) NOT NULL,
  `reference_key` VARCHAR(128) NOT NULL,
  `amount` DECIMAL(18, 2) NOT NULL,
  `status` VARCHAR(24) NOT NULL DEFAULT 'RESERVED',
  `actor_id` VARCHAR(191) NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,
  UNIQUE INDEX `nidhi_br_lim_res_key` (`tenant_id`, `app_type`, `branch_id`, `operation_kind`, `reference_key`),
  INDEX `nidhi_br_lim_res_day_idx` (`tenant_id`, `app_type`, `branch_id`, `business_date`, `operation_kind`, `channel`, `status`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `nidhi_coa_role_mappings` (
  `id` VARCHAR(128) NOT NULL,
  `tenant_id` VARCHAR(191) NOT NULL,
  `app_type` VARCHAR(32) NOT NULL,
  `role_key` VARCHAR(64) NOT NULL,
  `account_id` VARCHAR(191) NOT NULL,
  `expected_class_type` VARCHAR(24) NOT NULL,
  `revision_number` INTEGER NOT NULL DEFAULT 1,
  `approval_status` VARCHAR(24) NOT NULL DEFAULT 'DRAFT',
  `effective_from` DATE NOT NULL,
  `reason` VARCHAR(300) NOT NULL,
  `maker_id` VARCHAR(191) NOT NULL,
  `checker_id` VARCHAR(191) NULL,
  `review_notes` VARCHAR(500) NULL,
  `approved_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,
  UNIQUE INDEX `nidhi_coa_role_rev_key` (`tenant_id`, `app_type`, `role_key`, `revision_number`),
  INDEX `nidhi_coa_role_eff_idx` (`tenant_id`, `app_type`, `approval_status`, `effective_from`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `nidhi_opening_balance_snapshots` (
  `id` VARCHAR(128) NOT NULL,
  `tenant_id` VARCHAR(191) NOT NULL,
  `app_type` VARCHAR(32) NOT NULL,
  `branch_id` VARCHAR(191) NOT NULL,
  `cutover_key` VARCHAR(64) NOT NULL,
  `cutover_date` DATE NOT NULL,
  `mode` VARCHAR(24) NOT NULL DEFAULT 'OPENING_BALANCES',
  `trial_balance_json` JSON NOT NULL,
  `subledger_control_json` JSON NOT NULL,
  `total_debit` DECIMAL(18, 2) NOT NULL,
  `total_credit` DECIMAL(18, 2) NOT NULL,
  `balanced` BOOLEAN NOT NULL DEFAULT false,
  `subledger_matched` BOOLEAN NOT NULL DEFAULT false,
  `approval_status` VARCHAR(24) NOT NULL DEFAULT 'DRAFT',
  `posted_journal_entry_id` VARCHAR(191) NULL,
  `evidence_artifact_id` VARCHAR(128) NULL,
  `evidence_hash` CHAR(64) NOT NULL,
  `maker_id` VARCHAR(191) NOT NULL,
  `checker_id` VARCHAR(191) NULL,
  `review_notes` VARCHAR(500) NULL,
  `return_reason` VARCHAR(500) NULL,
  `approved_at` DATETIME(3) NULL,
  `posted_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,
  UNIQUE INDEX `nidhi_opening_balance_snapshots_posted_journal_entry_id_key` (`posted_journal_entry_id`),
  UNIQUE INDEX `nidhi_open_bal_cutover_key` (`tenant_id`, `app_type`, `branch_id`, `cutover_key`),
  INDEX `nidhi_open_bal_status_idx` (`tenant_id`, `app_type`, `approval_status`, `cutover_date`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

DROP TRIGGER IF EXISTS `nidhi_branch_gov_no_update`;
CREATE TRIGGER `nidhi_branch_gov_no_update` BEFORE UPDATE ON `nidhi_branch_governance_revisions` FOR EACH ROW
BEGIN
  IF OLD.`approved_at` IS NOT NULL THEN
    IF NOT (
      OLD.`id` <=> NEW.`id` AND OLD.`tenant_id` <=> NEW.`tenant_id` AND OLD.`app_type` <=> NEW.`app_type` AND
      OLD.`branch_id` <=> NEW.`branch_id` AND OLD.`revision_number` <=> NEW.`revision_number` AND
      OLD.`proposed_state` <=> NEW.`proposed_state` AND OLD.`branch_code` <=> NEW.`branch_code` AND
      OLD.`state` <=> NEW.`state` AND OLD.`district` <=> NEW.`district` AND OLD.`effective_from` <=> NEW.`effective_from` AND
      OLD.`maker_id` <=> NEW.`maker_id` AND OLD.`checker_id` <=> NEW.`checker_id` AND OLD.`approved_at` <=> NEW.`approved_at`
    ) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_BRANCH_GOVERNANCE';
    END IF;
  ELSEIF OLD.`approval_status` IN ('SUBMITTED', 'REJECTED') THEN
    IF NOT (
      OLD.`id` <=> NEW.`id` AND OLD.`tenant_id` <=> NEW.`tenant_id` AND OLD.`app_type` <=> NEW.`app_type` AND
      OLD.`branch_id` <=> NEW.`branch_id` AND OLD.`revision_number` <=> NEW.`revision_number` AND
      OLD.`proposed_state` <=> NEW.`proposed_state` AND OLD.`maker_id` <=> NEW.`maker_id`
    ) OR (NEW.`approved_at` IS NOT NULL AND (NEW.`checker_id` IS NULL OR NEW.`checker_id` = OLD.`maker_id`)) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_BRANCH_GOVERNANCE';
    END IF;
  END IF;
END;

DROP TRIGGER IF EXISTS `nidhi_branch_limit_rev_no_update`;
CREATE TRIGGER `nidhi_branch_limit_rev_no_update` BEFORE UPDATE ON `nidhi_branch_limit_revisions` FOR EACH ROW
BEGIN
  IF OLD.`approved_at` IS NOT NULL THEN
    IF NOT (
      OLD.`id` <=> NEW.`id` AND OLD.`tenant_id` <=> NEW.`tenant_id` AND OLD.`branch_id` <=> NEW.`branch_id` AND
      OLD.`operation_kind` <=> NEW.`operation_kind` AND OLD.`channel` <=> NEW.`channel` AND
      OLD.`per_txn_cap` <=> NEW.`per_txn_cap` AND OLD.`daily_cumulative_cap` <=> NEW.`daily_cumulative_cap` AND
      OLD.`effective_from` <=> NEW.`effective_from` AND OLD.`maker_id` <=> NEW.`maker_id` AND
      OLD.`checker_id` <=> NEW.`checker_id` AND OLD.`approved_at` <=> NEW.`approved_at`
    ) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_BRANCH_LIMIT';
    END IF;
  END IF;
END;

DROP TRIGGER IF EXISTS `nidhi_opening_snap_no_update`;
CREATE TRIGGER `nidhi_opening_snap_no_update` BEFORE UPDATE ON `nidhi_opening_balance_snapshots` FOR EACH ROW
BEGIN
  IF OLD.`approved_at` IS NOT NULL THEN
    IF NOT (
      OLD.`id` <=> NEW.`id` AND OLD.`tenant_id` <=> NEW.`tenant_id` AND OLD.`branch_id` <=> NEW.`branch_id` AND
      OLD.`cutover_key` <=> NEW.`cutover_key` AND OLD.`cutover_date` <=> NEW.`cutover_date` AND
      OLD.`total_debit` <=> NEW.`total_debit` AND OLD.`total_credit` <=> NEW.`total_credit` AND
      OLD.`maker_id` <=> NEW.`maker_id` AND OLD.`checker_id` <=> NEW.`checker_id` AND OLD.`approved_at` <=> NEW.`approved_at`
    ) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_OPENING_SNAPSHOT';
    END IF;
  END IF;
END;
