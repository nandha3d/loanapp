-- AlterTable
ALTER TABLE `nidhi_statutory_inputs` ADD COLUMN `statement_period_from` DATE NULL,
    ADD COLUMN `statement_period_to` DATE NULL,
    ADD COLUMN `audited_history_status` VARCHAR(32) NOT NULL DEFAULT 'AUDITED_AVAILABLE',
    ADD COLUMN `unaudited_history_reason` VARCHAR(500) NULL,
    ADD COLUMN `audited_free_reserves` DECIMAL(18, 2) NULL,
    ADD COLUMN `accumulated_losses` DECIMAL(18, 2) NULL,
    ADD COLUMN `intangible_assets` DECIMAL(18, 2) NULL,
    ADD COLUMN `excluded_capital` DECIMAL(18, 2) NULL,
    ADD COLUMN `audited_deposit_total` DECIMAL(18, 2) NULL,
    ADD COLUMN `npa_status` VARCHAR(24) NOT NULL DEFAULT 'KNOWN',
    ADD COLUMN `formula_version` VARCHAR(32) NOT NULL DEFAULT 'NOF-R11-V1',
    ADD COLUMN `evidence_artifact_id` VARCHAR(128) NULL,
    ADD COLUMN `professional_review_status` VARCHAR(40) NOT NULL DEFAULT 'UNVERIFIED_SYNTHETIC',
    ADD COLUMN `review_status` VARCHAR(24) NOT NULL DEFAULT 'LEGACY_IMPORTED',
    ADD COLUMN `revision_number` INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN `workflow_request_id` VARCHAR(128) NULL,
    ADD COLUMN `return_reason` VARCHAR(500) NULL,
    ADD COLUMN `review_notes` VARCHAR(500) NULL,
    ADD COLUMN `rule14_schedule_json` JSON NULL,
    ADD COLUMN `reviewed_at` DATETIME(3) NULL;

-- CreateIndex
CREATE INDEX `nidhi_statutory_input_status_idx` ON `nidhi_statutory_inputs`(`tenant_id`, `app_type`, `review_status`);

-- AlterTable
ALTER TABLE `nidhi_company_applicability_profiles` ADD COLUMN `commencement_status` VARCHAR(24) NULL,
    ADD COLUMN `fit_and_proper_status` VARCHAR(24) NULL,
    ADD COLUMN `three_profit_years_status` VARCHAR(24) NULL,
    ADD COLUMN `external_rate_effective_from` DATE NULL,
    ADD COLUMN `external_rate_effective_to` DATE NULL,
    ADD COLUMN `legal_identity_rev_id` VARCHAR(128) NULL,
    ADD COLUMN `statutory_input_id` VARCHAR(128) NULL,
    ADD COLUMN `professional_review_status` VARCHAR(40) NOT NULL DEFAULT 'UNVERIFIED_SYNTHETIC',
    ADD COLUMN `professional_reviewer_ref` VARCHAR(191) NULL,
    ADD COLUMN `professional_signed_at` DATETIME(3) NULL,
    ADD COLUMN `review_status` VARCHAR(24) NOT NULL DEFAULT 'SUBMITTED',
    ADD COLUMN `workflow_request_id` VARCHAR(128) NULL,
    ADD COLUMN `return_reason` VARCHAR(500) NULL,
    ADD COLUMN `review_notes` VARCHAR(500) NULL;

-- Backfill review_status for already-approved applicability profiles
UPDATE `nidhi_company_applicability_profiles`
SET `review_status` = 'APPROVED'
WHERE `approved_at` IS NOT NULL AND `review_status` = 'SUBMITTED';

-- CreateTable
CREATE TABLE `nidhi_company_legal_revisions` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `revision_number` INTEGER NOT NULL,
    `status` VARCHAR(24) NOT NULL DEFAULT 'DRAFT',
    `legal_name` VARCHAR(255) NOT NULL,
    `registration_type` VARCHAR(16) NOT NULL DEFAULT 'CIN',
    `registration_number` VARCHAR(80) NOT NULL,
    `registration_number_normalized` VARCHAR(80) NOT NULL,
    `incorporation_date` DATE NOT NULL,
    `registered_address` VARCHAR(300) NOT NULL,
    `registered_state` VARCHAR(96) NOT NULL,
    `registered_district` VARCHAR(96) NOT NULL,
    `registered_pin` VARCHAR(12) NOT NULL,
    `fiscal_year_start_month` INTEGER NOT NULL DEFAULT 4,
    `timezone` VARCHAR(60) NOT NULL DEFAULT 'Asia/Kolkata',
    `support_email` VARCHAR(191) NULL,
    `support_phone` VARCHAR(24) NULL,
    `directors_json` JSON NOT NULL,
    `evidence_links_json` JSON NOT NULL,
    `effective_from` DATE NULL,
    `effective_to` DATE NULL,
    `is_legacy_unverified` BOOLEAN NOT NULL DEFAULT false,
    `prior_revision_id` VARCHAR(128) NULL,
    `workflow_request_id` VARCHAR(128) NULL,
    `maker_id` VARCHAR(191) NOT NULL,
    `checker_id` VARCHAR(191) NULL,
    `return_reason` VARCHAR(500) NULL,
    `review_notes` VARCHAR(500) NULL,
    `submitted_at` DATETIME(3) NULL,
    `reviewed_at` DATETIME(3) NULL,
    `approved_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `nidhi_legal_rev_status_idx`(`tenant_id`, `app_type`, `status`, `approved_at`),
    INDEX `nidhi_legal_rev_reg_idx`(`registration_number_normalized`),
    UNIQUE INDEX `nidhi_legal_rev_num_key`(`tenant_id`, `app_type`, `revision_number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_registration_registry` (
    `id` VARCHAR(128) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `registration_number_normalized` VARCHAR(80) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `legal_revision_id` VARCHAR(128) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `nidhi_reg_id_norm_key`(`registration_number_normalized`),
    UNIQUE INDEX `nidhi_reg_id_tenant_key`(`tenant_id`, `app_type`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_working_day_calendars` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `year_month` VARCHAR(7) NOT NULL,
    `calendar_version` INTEGER NOT NULL DEFAULT 1,
    `status` VARCHAR(24) NOT NULL DEFAULT 'DRAFT',
    `last_working_day` DATE NOT NULL,
    `working_days_json` JSON NOT NULL,
    `rationale` VARCHAR(300) NOT NULL,
    `effective_from` DATE NOT NULL,
    `effective_to` DATE NULL,
    `workflow_request_id` VARCHAR(128) NULL,
    `maker_id` VARCHAR(191) NOT NULL,
    `checker_id` VARCHAR(191) NULL,
    `return_reason` VARCHAR(500) NULL,
    `review_notes` VARCHAR(500) NULL,
    `approved_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `nidhi_cal_ym_status_idx`(`tenant_id`, `app_type`, `year_month`, `status`),
    UNIQUE INDEX `nidhi_cal_ym_ver_key`(`tenant_id`, `app_type`, `year_month`, `calendar_version`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_reserve_investments` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `statutory_input_id` VARCHAR(128) NOT NULL,
    `institution_name` VARCHAR(191) NOT NULL,
    `instrument_type` VARCHAR(48) NOT NULL,
    `instrument_ref` VARCHAR(128) NOT NULL,
    `instrument_ref_normalized` VARCHAR(128) NOT NULL,
    `owner_entity_name` VARCHAR(255) NOT NULL,
    `principal_amount` DECIMAL(18, 2) NOT NULL,
    `eligible_amount` DECIMAL(18, 2) NOT NULL,
    `valuation_date` DATE NOT NULL,
    `maturity_date` DATE NULL,
    `encumbrance_status` VARCHAR(32) NOT NULL DEFAULT 'UNENCUMBERED',
    `eligibility_status` VARCHAR(32) NOT NULL DEFAULT 'INCLUDED',
    `exclusion_reason` VARCHAR(255) NULL,
    `evidence_artifact_id` VARCHAR(128) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `nidhi_res_inv_input_idx`(`tenant_id`, `app_type`, `statutory_input_id`),
    INDEX `nidhi_res_inv_ref_idx`(`tenant_id`, `app_type`, `instrument_ref_normalized`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `nidhi_reserve_investments` ADD CONSTRAINT `nidhi_reserve_investments_statutory_input_id_fkey` FOREIGN KEY (`statutory_input_id`) REFERENCES `nidhi_statutory_inputs`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

DROP TRIGGER IF EXISTS `nidhi_legal_rev_no_update`;
CREATE TRIGGER `nidhi_legal_rev_no_update` BEFORE UPDATE ON `nidhi_company_legal_revisions` FOR EACH ROW
BEGIN
  IF OLD.`approved_at` IS NOT NULL THEN
    IF NOT (
      OLD.`id` <=> NEW.`id` AND OLD.`tenant_id` <=> NEW.`tenant_id` AND OLD.`app_type` <=> NEW.`app_type` AND
      OLD.`revision_number` <=> NEW.`revision_number` AND OLD.`legal_name` <=> NEW.`legal_name` AND
      OLD.`registration_number_normalized` <=> NEW.`registration_number_normalized` AND OLD.`incorporation_date` <=> NEW.`incorporation_date` AND
      OLD.`registered_address` <=> NEW.`registered_address` AND OLD.`registered_state` <=> NEW.`registered_state` AND
      OLD.`registered_district` <=> NEW.`registered_district` AND OLD.`registered_pin` <=> NEW.`registered_pin` AND
      OLD.`fiscal_year_start_month` <=> NEW.`fiscal_year_start_month` AND OLD.`timezone` <=> NEW.`timezone` AND
      OLD.`directors_json` <=> NEW.`directors_json` AND OLD.`evidence_links_json` <=> NEW.`evidence_links_json` AND
      OLD.`maker_id` <=> NEW.`maker_id` AND OLD.`checker_id` <=> NEW.`checker_id` AND OLD.`approved_at` <=> NEW.`approved_at`
    ) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_LEGAL_REVISION';
    END IF;
  ELSEIF OLD.`status` IN ('SUBMITTED', 'REJECTED') THEN
    IF NOT (
      OLD.`id` <=> NEW.`id` AND OLD.`tenant_id` <=> NEW.`tenant_id` AND OLD.`app_type` <=> NEW.`app_type` AND
      OLD.`revision_number` <=> NEW.`revision_number` AND OLD.`legal_name` <=> NEW.`legal_name` AND
      OLD.`registration_number_normalized` <=> NEW.`registration_number_normalized` AND OLD.`incorporation_date` <=> NEW.`incorporation_date` AND
      OLD.`registered_address` <=> NEW.`registered_address` AND OLD.`directors_json` <=> NEW.`directors_json` AND
      OLD.`evidence_links_json` <=> NEW.`evidence_links_json` AND OLD.`maker_id` <=> NEW.`maker_id`
    ) OR (NEW.`approved_at` IS NOT NULL AND (NEW.`checker_id` IS NULL OR NEW.`checker_id` = OLD.`maker_id`)) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_LEGAL_REVISION';
    END IF;
  END IF;
END;

DROP TRIGGER IF EXISTS `nidhi_statutory_input_no_update`;
CREATE TRIGGER `nidhi_statutory_input_no_update` BEFORE UPDATE ON `nidhi_statutory_inputs` FOR EACH ROW
BEGIN
  IF OLD.`approved_at` IS NOT NULL THEN
    IF NOT (
      OLD.`id` <=> NEW.`id` AND OLD.`tenant_id` <=> NEW.`tenant_id` AND OLD.`app_type` <=> NEW.`app_type` AND
      OLD.`as_of_date` <=> NEW.`as_of_date` AND OLD.`effective_from` <=> NEW.`effective_from` AND OLD.`effective_to` <=> NEW.`effective_to` AND
      OLD.`paid_up_equity_share_capital` <=> NEW.`paid_up_equity_share_capital` AND OLD.`audited_free_reserves` <=> NEW.`audited_free_reserves` AND
      OLD.`accumulated_losses` <=> NEW.`accumulated_losses` AND OLD.`intangible_assets` <=> NEW.`intangible_assets` AND
      OLD.`net_owned_funds` <=> NEW.`net_owned_funds` AND OLD.`eligible_unencumbered_reserve` <=> NEW.`eligible_unencumbered_reserve` AND
      OLD.`approved_reserve_reference_date` <=> NEW.`approved_reserve_reference_date` AND OLD.`evidence_hash` <=> NEW.`evidence_hash` AND
      OLD.`maker_id` <=> NEW.`maker_id` AND OLD.`checker_id` <=> NEW.`checker_id` AND OLD.`approved_at` <=> NEW.`approved_at`
    ) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_STATUTORY_INPUT';
    END IF;
  ELSE
    IF NOT (
      OLD.`id` <=> NEW.`id` AND OLD.`tenant_id` <=> NEW.`tenant_id` AND OLD.`app_type` <=> NEW.`app_type` AND
      OLD.`maker_id` <=> NEW.`maker_id`
    ) OR (NEW.`approved_at` IS NOT NULL AND (NEW.`checker_id` IS NULL OR NEW.`checker_id` = OLD.`maker_id`)) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_STATUTORY_INPUT';
    END IF;
  END IF;
END;

DROP TRIGGER IF EXISTS `nidhi_working_calendar_no_update`;
CREATE TRIGGER `nidhi_working_calendar_no_update` BEFORE UPDATE ON `nidhi_working_day_calendars` FOR EACH ROW
BEGIN
  IF OLD.`approved_at` IS NOT NULL THEN
    IF NOT (
      OLD.`id` <=> NEW.`id` AND OLD.`tenant_id` <=> NEW.`tenant_id` AND OLD.`app_type` <=> NEW.`app_type` AND
      OLD.`year_month` <=> NEW.`year_month` AND OLD.`calendar_version` <=> NEW.`calendar_version` AND
      OLD.`last_working_day` <=> NEW.`last_working_day` AND OLD.`working_days_json` <=> NEW.`working_days_json` AND
      OLD.`maker_id` <=> NEW.`maker_id` AND OLD.`checker_id` <=> NEW.`checker_id` AND OLD.`approved_at` <=> NEW.`approved_at`
    ) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_WORKING_CALENDAR';
    END IF;
  ELSEIF OLD.`status` IN ('SUBMITTED', 'REJECTED') THEN
    IF NOT (
      OLD.`id` <=> NEW.`id` AND OLD.`tenant_id` <=> NEW.`tenant_id` AND OLD.`app_type` <=> NEW.`app_type` AND
      OLD.`year_month` <=> NEW.`year_month` AND OLD.`last_working_day` <=> NEW.`last_working_day` AND
      OLD.`working_days_json` <=> NEW.`working_days_json` AND OLD.`maker_id` <=> NEW.`maker_id`
    ) OR (NEW.`approved_at` IS NOT NULL AND (NEW.`checker_id` IS NULL OR NEW.`checker_id` = OLD.`maker_id`)) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_WORKING_CALENDAR';
    END IF;
  END IF;
END;
