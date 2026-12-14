-- AlterTable
ALTER TABLE `nidhi_deposit_accounts` ADD COLUMN `application_metadata` JSON NULL,
    ADD COLUMN `disclosures_accepted_at` DATETIME(3) NULL,
    ADD COLUMN `maturity_instruction` VARCHAR(48) NULL,
    ADD COLUMN `payment_mode_preference` VARCHAR(32) NULL,
    ADD COLUMN `payout_destination` JSON NULL,
    ADD COLUMN `payout_option` VARCHAR(32) NULL,
    ADD COLUMN `return_reason` VARCHAR(500) NULL,
    ADD COLUMN `revision` INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN `submitted_at` DATETIME(3) NULL,
    ADD COLUMN `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    ADD COLUMN `workflow_request_id` VARCHAR(128) NULL;

-- AlterTable
ALTER TABLE `nidhi_deposit_product_versions` ADD COLUMN `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    ADD COLUMN `description` VARCHAR(500) NULL,
    ADD COLUMN `name` VARCHAR(191) NULL,
    ADD COLUMN `policy_revision_id` VARCHAR(128) NULL,
    ADD COLUMN `retired_at` DATETIME(3) NULL,
    ADD COLUMN `return_reason` VARCHAR(500) NULL,
    ADD COLUMN `reviewed_at` DATETIME(3) NULL,
    ADD COLUMN `revision_number` INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN `status` VARCHAR(32) NOT NULL DEFAULT 'DRAFT',
    ADD COLUMN `supersedes_version_id` VARCHAR(128) NULL,
    ADD COLUMN `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    ADD COLUMN `workflow_request_id` VARCHAR(128) NULL;

-- Backfill pre-existing approved deposit product versions
UPDATE `nidhi_deposit_product_versions`
SET `status` = 'APPROVED'
WHERE `approved_at` IS NOT NULL AND `status` = 'DRAFT';

-- CreateTable
CREATE TABLE `nidhi_deposit_policy_revisions` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `policy_version_id` VARCHAR(191) NOT NULL,
    `revision_number` INTEGER NOT NULL,
    `status` VARCHAR(32) NOT NULL DEFAULT 'DRAFT',
    `effective_from` DATE NOT NULL,
    `effective_to` DATE NOT NULL,
    `minimum_fd_months` INTEGER NOT NULL,
    `minimum_rd_months` INTEGER NOT NULL,
    `maximum_months` INTEGER NOT NULL,
    `maximum_rate` DECIMAL(9, 6) NOT NULL,
    `maximum_deposit_liability` DECIMAL(18, 2) NOT NULL,
    `branch_allocations` JSON NULL,
    `notes` VARCHAR(500) NULL,
    `return_reason` VARCHAR(500) NULL,
    `evidence_hash` CHAR(64) NOT NULL,
    `supersedes_id` VARCHAR(128) NULL,
    `workflow_request_id` VARCHAR(128) NULL,
    `maker_id` VARCHAR(191) NOT NULL,
    `checker_id` VARCHAR(191) NULL,
    `submitted_at` DATETIME(3) NULL,
    `reviewed_at` DATETIME(3) NULL,
    `approved_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `nidhi_deposit_policy_rev_eff_idx`(`tenant_id`, `app_type`, `status`, `effective_from`, `effective_to`),
    UNIQUE INDEX `nidhi_deposit_policy_rev_key`(`tenant_id`, `app_type`, `policy_version_id`, `revision_number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_deposit_chart_imports` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `product_version_id` VARCHAR(128) NULL,
    `kind` VARCHAR(8) NOT NULL,
    `file_name` VARCHAR(191) NOT NULL,
    `sheet_name` VARCHAR(64) NOT NULL,
    `file_hash` CHAR(64) NOT NULL,
    `status` VARCHAR(32) NOT NULL DEFAULT 'STAGED',
    `total_rows` INTEGER NOT NULL,
    `matched_rows` INTEGER NOT NULL,
    `variance_rows` INTEGER NOT NULL,
    `exception_count` INTEGER NOT NULL,
    `exceptions_json` JSON NULL,
    `reconciliation_notes` VARCHAR(500) NULL,
    `maker_id` VARCHAR(191) NOT NULL,
    `checker_id` VARCHAR(191) NULL,
    `reviewed_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `nidhi_deposit_chart_imp_idx`(`tenant_id`, `app_type`, `branch_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_deposit_chart_import_rows` (
    `id` VARCHAR(128) NOT NULL,
    `import_id` VARCHAR(128) NOT NULL,
    `row_index` INTEGER NOT NULL,
    `source_cell` VARCHAR(48) NOT NULL,
    `monthly_amount` DECIMAL(18, 2) NOT NULL,
    `tenure_months` INTEGER NOT NULL,
    `annual_rate` DECIMAL(9, 6) NOT NULL,
    `chart_maturity_amount` DECIMAL(18, 2) NOT NULL,
    `engine_maturity_amount` DECIMAL(18, 2) NOT NULL,
    `variance_amount` DECIMAL(18, 2) NOT NULL,
    `status` VARCHAR(32) NOT NULL,
    `note` VARCHAR(255) NULL,

    UNIQUE INDEX `nidhi_deposit_chart_row_key`(`import_id`, `row_index`, `tenure_months`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_deposit_certificates` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `account_id` VARCHAR(128) NOT NULL,
    `kind` VARCHAR(24) NOT NULL,
    `serial_number` VARCHAR(64) NOT NULL,
    `version_no` INTEGER NOT NULL DEFAULT 1,
    `status` VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
    `snapshot_json` JSON NOT NULL,
    `rendered_bytes_checksum` CHAR(64) NOT NULL,
    `reprint_count` INTEGER NOT NULL DEFAULT 0,
    `amendment_reason` VARCHAR(255) NULL,
    `supersedes_id` VARCHAR(128) NULL,
    `issued_by_id` VARCHAR(191) NOT NULL,
    `authorized_by_id` VARCHAR(191) NULL,
    `issued_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `superseded_at` DATETIME(3) NULL,

    INDEX `nidhi_deposit_cert_acc_idx`(`tenant_id`, `app_type`, `branch_id`, `account_id`, `status`),
    UNIQUE INDEX `nidhi_deposit_cert_serial_key`(`tenant_id`, `app_type`, `branch_id`, `serial_number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_deposit_migration_batches` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `batch_ref` VARCHAR(64) NOT NULL,
    `file_hash` CHAR(64) NOT NULL,
    `status` VARCHAR(32) NOT NULL DEFAULT 'DRY_RUN',
    `total_rows` INTEGER NOT NULL,
    `matched_rows` INTEGER NOT NULL,
    `quarantined_rows` INTEGER NOT NULL,
    `payload_json` JSON NOT NULL,
    `exceptions_json` JSON NOT NULL,
    `maker_id` VARCHAR(191) NOT NULL,
    `checker_id` VARCHAR(191) NULL,
    `approved_at` DATETIME(3) NULL,
    `applied_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `nidhi_deposit_mig_batch_key`(`tenant_id`, `app_type`, `branch_id`, `batch_ref`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `nidhi_deposit_chart_import_rows` ADD CONSTRAINT `nidhi_deposit_chart_import_rows_import_id_fkey` FOREIGN KEY (`import_id`) REFERENCES `nidhi_deposit_chart_imports`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nidhi_deposit_certificates` ADD CONSTRAINT `nidhi_deposit_certificates_tenant_id_app_type_branch_id_acc_fkey` FOREIGN KEY (`tenant_id`, `app_type`, `branch_id`, `account_id`) REFERENCES `nidhi_deposit_accounts`(`tenant_id`, `app_type`, `branch_id`, `id`) ON DELETE RESTRICT ON UPDATE CASCADE;

DROP TRIGGER IF EXISTS `nidhi_deposit_version_no_update`;
CREATE TRIGGER `nidhi_deposit_version_no_update` BEFORE UPDATE ON `nidhi_deposit_product_versions` FOR EACH ROW
BEGIN
  IF OLD.`approved_at` IS NOT NULL THEN
    IF NOT (
      OLD.`id` <=> NEW.`id` AND OLD.`tenant_id` <=> NEW.`tenant_id` AND OLD.`app_type` <=> NEW.`app_type` AND
      OLD.`branch_id` <=> NEW.`branch_id` AND OLD.`product_id` <=> NEW.`product_id` AND OLD.`limits_id` <=> NEW.`limits_id` AND
      OLD.`version_code` <=> NEW.`version_code` AND OLD.`effective_from` <=> NEW.`effective_from` AND OLD.`effective_to` <=> NEW.`effective_to` AND
      OLD.`terms` <=> NEW.`terms` AND OLD.`evidence_hash` <=> NEW.`evidence_hash` AND OLD.`maker_id` <=> NEW.`maker_id` AND
      OLD.`approved_at` <=> NEW.`approved_at` AND OLD.`checker_id` <=> NEW.`checker_id`
    ) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_DEPOSIT_VERSION';
    END IF;
  ELSE
    IF NOT (
      OLD.`id` <=> NEW.`id` AND OLD.`tenant_id` <=> NEW.`tenant_id` AND OLD.`app_type` <=> NEW.`app_type` AND
      OLD.`branch_id` <=> NEW.`branch_id` AND OLD.`product_id` <=> NEW.`product_id` AND OLD.`maker_id` <=> NEW.`maker_id`
    ) OR (NEW.`approved_at` IS NOT NULL AND (NEW.`checker_id` IS NULL OR NEW.`checker_id` = OLD.`maker_id`)) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_DEPOSIT_VERSION';
    END IF;
  END IF;
END;

DROP TRIGGER IF EXISTS `nidhi_deposit_account_contract_no_update`;
CREATE TRIGGER `nidhi_deposit_account_contract_no_update` BEFORE UPDATE ON `nidhi_deposit_accounts` FOR EACH ROW
BEGIN
  IF OLD.`approved_at` IS NOT NULL OR OLD.`status` NOT IN ('draft', 'returned') THEN
    IF NOT (
      OLD.`id` <=> NEW.`id` AND OLD.`tenant_id` <=> NEW.`tenant_id` AND OLD.`app_type` <=> NEW.`app_type` AND OLD.`branch_id` <=> NEW.`branch_id` AND
      OLD.`member_profile_id` <=> NEW.`member_profile_id` AND OLD.`product_version_id` <=> NEW.`product_version_id` AND
      OLD.`share_terms_id` <=> NEW.`share_terms_id` AND OLD.`eligible_share_count` <=> NEW.`eligible_share_count` AND
      OLD.`account_number` <=> NEW.`account_number` AND OLD.`request_key` <=> NEW.`request_key` AND OLD.`kind` <=> NEW.`kind` AND
      OLD.`opened_on` <=> NEW.`opened_on` AND OLD.`maturity_date` <=> NEW.`maturity_date` AND OLD.`tenure_months` <=> NEW.`tenure_months` AND
      OLD.`contracted_amount` <=> NEW.`contracted_amount` AND OLD.`annual_rate` <=> NEW.`annual_rate` AND OLD.`quote_hash` <=> NEW.`quote_hash` AND
      OLD.`evidence_hash` <=> NEW.`evidence_hash` AND OLD.`nominee_revision` <=> NEW.`nominee_revision` AND OLD.`maker_id` <=> NEW.`maker_id`
    ) OR (OLD.`approved_at` IS NOT NULL AND NOT (
      OLD.`approved_at` <=> NEW.`approved_at` AND OLD.`checker_id` <=> NEW.`checker_id` AND OLD.`approval_decision_id` <=> NEW.`approval_decision_id`
    )) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_DEPOSIT_CONTRACT';
    END IF;
  END IF;
END;
