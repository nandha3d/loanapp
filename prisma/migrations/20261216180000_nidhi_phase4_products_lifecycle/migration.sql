-- Phase 4: Financial Product Schemes & Account Lifecycle (Canonical Savings + Secured Lending)

CREATE TABLE `nidhi_savings_scheme_versions` (
  `id` VARCHAR(128) NOT NULL,
  `tenant_id` VARCHAR(191) NOT NULL,
  `app_type` VARCHAR(32) NOT NULL,
  `branch_id` VARCHAR(191) NULL,
  `scheme_code` VARCHAR(64) NOT NULL,
  `name` VARCHAR(191) NOT NULL,
  `revision_number` INTEGER NOT NULL DEFAULT 1,
  `status` VARCHAR(32) NOT NULL DEFAULT 'DRAFT',
  `enabled` BOOLEAN NOT NULL DEFAULT true,
  `not_applicable_reason` VARCHAR(500) NULL,
  `effective_from` DATE NOT NULL,
  `effective_to` DATE NOT NULL,
  `min_opening_balance` DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
  `min_maintained_balance` DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
  `max_balance` DECIMAL(18, 2) NULL,
  `daily_withdrawal_cap` DECIMAL(18, 2) NULL,
  `annual_rate_pct` DECIMAL(9, 6) NOT NULL,
  `interest_basis` VARCHAR(32) NOT NULL DEFAULT 'DAILY_CLEARED',
  `day_count_basis` VARCHAR(32) NOT NULL DEFAULT 'ACTUAL_365',
  `rounding_mode` VARCHAR(24) NOT NULL DEFAULT 'HALF_UP',
  `allow_zero_opening` BOOLEAN NOT NULL DEFAULT false,
  `cheque_facility_allowed` BOOLEAN NOT NULL DEFAULT false,
  `withholding_policy_id` VARCHAR(128) NULL,
  `disclosure_template_id` VARCHAR(128) NULL,
  `return_reason` VARCHAR(500) NULL,
  `evidence_hash` CHAR(64) NOT NULL,
  `maker_id` VARCHAR(191) NOT NULL,
  `checker_id` VARCHAR(191) NULL,
  `approved_at` DATETIME(3) NULL,
  `retired_at` DATETIME(3) NULL,
  `workflow_request_id` VARCHAR(128) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,

  UNIQUE INDEX `nidhi_sav_scheme_rev_key`(`tenant_id`, `app_type`, `scheme_code`, `revision_number`),
  INDEX `nidhi_sav_scheme_eff_idx`(`tenant_id`, `app_type`, `branch_id`, `status`, `effective_from`, `effective_to`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `nidhi_savings_accounts` (
  `id` VARCHAR(128) NOT NULL,
  `tenant_id` VARCHAR(191) NOT NULL,
  `app_type` VARCHAR(32) NOT NULL,
  `branch_id` VARCHAR(191) NOT NULL,
  `account_number` VARCHAR(64) NOT NULL,
  `member_profile_id` VARCHAR(128) NOT NULL,
  `scheme_version_id` VARCHAR(128) NOT NULL,
  `status` VARCHAR(32) NOT NULL DEFAULT 'PENDING_APPROVAL',
  `posted_balance` DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
  `uncleared_balance` DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
  `hold_amount` DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
  `freeze_reason` VARCHAR(500) NULL,
  `freeze_scope` VARCHAR(24) NULL,
  `freeze_effective_date` DATE NULL,
  `disclosure_acceptance_id` VARCHAR(128) NULL,
  `opened_by_id` VARCHAR(191) NOT NULL,
  `approved_by_id` VARCHAR(191) NULL,
  `opened_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `closed_at` DATETIME(3) NULL,
  `version` INTEGER NOT NULL DEFAULT 1,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,

  UNIQUE INDEX `nidhi_sav_acct_num_key`(`tenant_id`, `app_type`, `account_number`),
  INDEX `nidhi_sav_acct_member_idx`(`tenant_id`, `app_type`, `branch_id`, `member_profile_id`, `status`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `nidhi_savings_transactions` (
  `id` VARCHAR(128) NOT NULL,
  `tenant_id` VARCHAR(191) NOT NULL,
  `app_type` VARCHAR(32) NOT NULL,
  `branch_id` VARCHAR(191) NOT NULL,
  `account_id` VARCHAR(128) NOT NULL,
  `idempotency_key` VARCHAR(128) NOT NULL,
  `tx_type` VARCHAR(32) NOT NULL,
  `amount` DECIMAL(18, 2) NOT NULL,
  `tax_amount` DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
  `net_amount` DECIMAL(18, 2) NOT NULL,
  `channel` VARCHAR(32) NOT NULL,
  `cleared` BOOLEAN NOT NULL DEFAULT true,
  `business_date` DATE NOT NULL,
  `status` VARCHAR(24) NOT NULL DEFAULT 'POSTED',
  `reversed_by_tx_id` VARCHAR(128) NULL,
  `original_tx_id` VARCHAR(128) NULL,
  `financial_event_id` VARCHAR(128) NULL,
  `journal_entry_id` VARCHAR(128) NULL,
  `bank_line_id` VARCHAR(128) NULL,
  `maker_id` VARCHAR(191) NOT NULL,
  `checker_id` VARCHAR(191) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  UNIQUE INDEX `nidhi_sav_tx_idem_key`(`tenant_id`, `app_type`, `idempotency_key`),
  INDEX `nidhi_sav_tx_acct_idx`(`tenant_id`, `app_type`, `account_id`, `business_date`, `status`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `nidhi_savings_holds` (
  `id` VARCHAR(128) NOT NULL,
  `tenant_id` VARCHAR(191) NOT NULL,
  `app_type` VARCHAR(32) NOT NULL,
  `branch_id` VARCHAR(191) NOT NULL,
  `account_id` VARCHAR(128) NOT NULL,
  `hold_amount` DECIMAL(18, 2) NOT NULL,
  `reason` VARCHAR(500) NOT NULL,
  `evidence_hash` CHAR(64) NOT NULL,
  `status` VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
  `maker_id` VARCHAR(191) NOT NULL,
  `checker_id` VARCHAR(191) NULL,
  `effective_date` DATE NOT NULL,
  `released_at` DATETIME(3) NULL,
  `released_by_id` VARCHAR(191) NULL,
  `release_reason` VARCHAR(500) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  INDEX `nidhi_sav_hold_acct_idx`(`tenant_id`, `app_type`, `account_id`, `status`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `nidhi_savings_interest_batches` (
  `id` VARCHAR(128) NOT NULL,
  `tenant_id` VARCHAR(191) NOT NULL,
  `app_type` VARCHAR(32) NOT NULL,
  `branch_id` VARCHAR(191) NOT NULL,
  `account_id` VARCHAR(128) NOT NULL,
  `period_key` VARCHAR(32) NOT NULL,
  `business_date` DATE NOT NULL,
  `eligible_balance` DECIMAL(18, 2) NOT NULL,
  `annual_rate_pct` DECIMAL(9, 6) NOT NULL,
  `days` INTEGER NOT NULL,
  `gross_interest` DECIMAL(18, 2) NOT NULL,
  `tax_amount` DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
  `net_interest` DECIMAL(18, 2) NOT NULL,
  `financial_event_id` VARCHAR(128) NULL,
  `maker_id` VARCHAR(191) NOT NULL,
  `checker_id` VARCHAR(191) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  UNIQUE INDEX `nidhi_sav_int_period_key`(`tenant_id`, `app_type`, `account_id`, `period_key`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `nidhi_loan_scheme_versions` (
  `id` VARCHAR(128) NOT NULL,
  `tenant_id` VARCHAR(191) NOT NULL,
  `app_type` VARCHAR(32) NOT NULL,
  `branch_id` VARCHAR(191) NULL,
  `scheme_code` VARCHAR(64) NOT NULL,
  `name` VARCHAR(191) NOT NULL,
  `revision_number` INTEGER NOT NULL DEFAULT 1,
  `lending_terms_id` VARCHAR(128) NOT NULL,
  `collateral_class` VARCHAR(32) NOT NULL,
  `status` VARCHAR(32) NOT NULL DEFAULT 'DRAFT',
  `effective_from` DATE NOT NULL,
  `effective_to` DATE NOT NULL,
  `min_principal` DECIMAL(18, 2) NOT NULL,
  `max_principal` DECIMAL(18, 2) NOT NULL,
  `min_tenure_months` INTEGER NOT NULL,
  `max_tenure_months` INTEGER NOT NULL,
  `annual_rate_pct` DECIMAL(9, 6) NOT NULL,
  `pricing_method` VARCHAR(48) NOT NULL DEFAULT 'REDUCING_BALANCE_EQUAL_MONTH',
  `max_ltv_pct` DECIMAL(9, 6) NOT NULL,
  `repayment_frequency` VARCHAR(24) NOT NULL DEFAULT 'MONTHLY',
  `allocation_order_json` JSON NOT NULL,
  `disclosure_template_id` VARCHAR(128) NULL,
  `evidence_hash` CHAR(64) NOT NULL,
  `maker_id` VARCHAR(191) NOT NULL,
  `checker_id` VARCHAR(191) NULL,
  `approved_at` DATETIME(3) NULL,
  `retired_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,

  UNIQUE INDEX `nidhi_loan_scheme_rev_key`(`tenant_id`, `app_type`, `scheme_code`, `revision_number`),
  INDEX `nidhi_loan_scheme_cls_idx`(`tenant_id`, `app_type`, `branch_id`, `collateral_class`, `status`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `nidhi_collateral_valuations` (
  `id` VARCHAR(128) NOT NULL,
  `tenant_id` VARCHAR(191) NOT NULL,
  `app_type` VARCHAR(32) NOT NULL,
  `branch_id` VARCHAR(191) NOT NULL,
  `collateral_ref` VARCHAR(128) NOT NULL,
  `collateral_class` VARCHAR(32) NOT NULL,
  `member_profile_id` VARCHAR(128) NOT NULL,
  `deposit_account_id` VARCHAR(128) NULL,
  `valuer_id` VARCHAR(191) NOT NULL,
  `valuation_date` DATE NOT NULL,
  `valid_until_date` DATE NOT NULL,
  `gross_market_value` DECIMAL(18, 2) NOT NULL,
  `haircut_pct` DECIMAL(9, 6) NOT NULL DEFAULT 0.000000,
  `eligible_value` DECIMAL(18, 2) NOT NULL,
  `evidence_hash` CHAR(64) NOT NULL,
  `status` VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  INDEX `nidhi_col_val_ref_idx`(`tenant_id`, `app_type`, `branch_id`, `collateral_ref`, `status`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `nidhi_collateral_custody_events` (
  `id` VARCHAR(128) NOT NULL,
  `tenant_id` VARCHAR(191) NOT NULL,
  `app_type` VARCHAR(32) NOT NULL,
  `branch_id` VARCHAR(191) NOT NULL,
  `collateral_ref` VARCHAR(128) NOT NULL,
  `loan_id` VARCHAR(128) NULL,
  `event_type` VARCHAR(32) NOT NULL,
  `vault_location` VARCHAR(128) NULL,
  `handover_receipt_ref` VARCHAR(128) NULL,
  `evidence_hash` CHAR(64) NULL,
  `actor_id` VARCHAR(191) NOT NULL,
  `checker_id` VARCHAR(191) NULL,
  `notes` VARCHAR(500) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  INDEX `nidhi_col_custody_ref_idx`(`tenant_id`, `app_type`, `branch_id`, `collateral_ref`, `created_at`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

DROP TRIGGER IF EXISTS `nidhi_sav_scheme_no_update`;
CREATE TRIGGER `nidhi_sav_scheme_no_update` BEFORE UPDATE ON `nidhi_savings_scheme_versions` FOR EACH ROW
BEGIN
  IF OLD.`approved_at` IS NOT NULL THEN
    IF NOT (
      OLD.`id` <=> NEW.`id` AND OLD.`tenant_id` <=> NEW.`tenant_id` AND OLD.`app_type` <=> NEW.`app_type` AND
      OLD.`scheme_code` <=> NEW.`scheme_code` AND OLD.`revision_number` <=> NEW.`revision_number` AND
      OLD.`annual_rate_pct` <=> NEW.`annual_rate_pct` AND OLD.`min_opening_balance` <=> NEW.`min_opening_balance` AND
      OLD.`min_maintained_balance` <=> NEW.`min_maintained_balance` AND OLD.`effective_from` <=> NEW.`effective_from` AND
      OLD.`effective_to` <=> NEW.`effective_to` AND OLD.`maker_id` <=> NEW.`maker_id` AND
      OLD.`checker_id` <=> NEW.`checker_id` AND OLD.`approved_at` <=> NEW.`approved_at` AND
      NEW.`status` = 'RETIRED' AND NEW.`retired_at` IS NOT NULL
    ) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_SAVINGS_SCHEME';
    END IF;
  ELSEIF NEW.`approved_at` IS NOT NULL AND (NEW.`checker_id` IS NULL OR NEW.`checker_id` = OLD.`maker_id`) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'NIDHI_POLICY_SELF_APPROVAL_DENIED';
  END IF;
END;

DROP TRIGGER IF EXISTS `nidhi_sav_tx_no_delete`;
CREATE TRIGGER `nidhi_sav_tx_no_delete` BEFORE DELETE ON `nidhi_savings_transactions` FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_SAVINGS_TX';
END;

DROP TRIGGER IF EXISTS `nidhi_sav_tx_no_update`;
CREATE TRIGGER `nidhi_sav_tx_no_update` BEFORE UPDATE ON `nidhi_savings_transactions` FOR EACH ROW
BEGIN
  IF NOT (
    OLD.`id` <=> NEW.`id` AND OLD.`tenant_id` <=> NEW.`tenant_id` AND OLD.`app_type` <=> NEW.`app_type` AND
    OLD.`account_id` <=> NEW.`account_id` AND OLD.`amount` <=> NEW.`amount` AND OLD.`tx_type` <=> NEW.`tx_type` AND
    (
      (OLD.`status` = 'PENDING' AND NEW.`status` IN ('POSTED', 'REVERSED') AND NEW.`cleared` = true) OR
      (OLD.`status` = 'POSTED' AND NEW.`status` = 'REVERSED' AND NEW.`reversed_by_tx_id` IS NOT NULL)
    )
  ) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_SAVINGS_TX';
  END IF;
END;

DROP TRIGGER IF EXISTS `nidhi_sav_int_batch_no_update`;
CREATE TRIGGER `nidhi_sav_int_batch_no_update` BEFORE UPDATE ON `nidhi_savings_interest_batches` FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_SAVINGS_INTEREST_BATCH';
END;

DROP TRIGGER IF EXISTS `nidhi_sav_int_batch_no_delete`;
CREATE TRIGGER `nidhi_sav_int_batch_no_delete` BEFORE DELETE ON `nidhi_savings_interest_batches` FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_SAVINGS_INTEREST_BATCH';
END;

DROP TRIGGER IF EXISTS `nidhi_loan_scheme_no_update`;
CREATE TRIGGER `nidhi_loan_scheme_no_update` BEFORE UPDATE ON `nidhi_loan_scheme_versions` FOR EACH ROW
BEGIN
  IF OLD.`approved_at` IS NOT NULL THEN
    IF NOT (
      OLD.`id` <=> NEW.`id` AND OLD.`tenant_id` <=> NEW.`tenant_id` AND OLD.`app_type` <=> NEW.`app_type` AND
      OLD.`scheme_code` <=> NEW.`scheme_code` AND OLD.`revision_number` <=> NEW.`revision_number` AND
      OLD.`lending_terms_id` <=> NEW.`lending_terms_id` AND OLD.`collateral_class` <=> NEW.`collateral_class` AND
      OLD.`annual_rate_pct` <=> NEW.`annual_rate_pct` AND OLD.`max_ltv_pct` <=> NEW.`max_ltv_pct` AND
      OLD.`min_principal` <=> NEW.`min_principal` AND OLD.`max_principal` <=> NEW.`max_principal` AND
      OLD.`maker_id` <=> NEW.`maker_id` AND OLD.`checker_id` <=> NEW.`checker_id` AND
      OLD.`approved_at` <=> NEW.`approved_at` AND NEW.`status` = 'RETIRED' AND NEW.`retired_at` IS NOT NULL
    ) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_LOAN_SCHEME';
    END IF;
  ELSEIF NEW.`approved_at` IS NOT NULL AND (NEW.`checker_id` IS NULL OR NEW.`checker_id` = OLD.`maker_id`) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'NIDHI_POLICY_SELF_APPROVAL_DENIED';
  END IF;
END;

DROP TRIGGER IF EXISTS `nidhi_col_val_no_delete`;
CREATE TRIGGER `nidhi_col_val_no_delete` BEFORE DELETE ON `nidhi_collateral_valuations` FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_COLLATERAL_VALUATION';
END;

DROP TRIGGER IF EXISTS `nidhi_col_custody_no_update`;
CREATE TRIGGER `nidhi_col_custody_no_update` BEFORE UPDATE ON `nidhi_collateral_custody_events` FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_CUSTODY_EVENT';
END;

DROP TRIGGER IF EXISTS `nidhi_col_custody_no_delete`;
CREATE TRIGGER `nidhi_col_custody_no_delete` BEFORE DELETE ON `nidhi_collateral_custody_events` FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_CUSTODY_EVENT';
END;
