-- CreateTable
CREATE TABLE `nidhi_bank_export_batches` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `payout_batch_id` VARCHAR(128) NOT NULL,
    `adapter_version` VARCHAR(32) NOT NULL,
    `file_format` VARCHAR(32) NOT NULL,
    `file_hash` CHAR(64) NOT NULL,
    `control_count` INTEGER NOT NULL,
    `control_sum` DECIMAL(18, 2) NOT NULL,
    `artifact_body` TEXT NOT NULL,
    `exported_by` VARCHAR(191) NOT NULL,
    `exported_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `nidhi_bank_export_batches_payout_batch_id_key`(`payout_batch_id`),
    INDEX `nidhi_bank_export_scope_idx`(`tenant_id`, `app_type`, `branch_id`, `exported_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_bank_split_mappings` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `bank_line_id` VARCHAR(191) NOT NULL,
    `payout_attempt_id` VARCHAR(128) NOT NULL,
    `amount` DECIMAL(18, 2) NOT NULL,
    `maker_id` VARCHAR(191) NOT NULL,
    `checker_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `nidhi_bank_split_mappings_payout_attempt_id_key`(`payout_attempt_id`),
    INDEX `nidhi_bank_split_line_idx`(`tenant_id`, `app_type`, `branch_id`, `bank_line_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_tally_export_manifests` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `period_from` DATE NOT NULL,
    `period_to` DATE NOT NULL,
    `ledger_version` VARCHAR(64) NOT NULL,
    `voucher_count` INTEGER NOT NULL,
    `total_debit` DECIMAL(18, 2) NOT NULL,
    `total_credit` DECIMAL(18, 2) NOT NULL,
    `file_hash` CHAR(64) NOT NULL,
    `voucher_ids_json` JSON NOT NULL,
    `source_event_ids_json` JSON NOT NULL,
    `xml_payload` TEXT NOT NULL,
    `exported_by` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `nidhi_tally_manifest_key`(`tenant_id`, `app_type`, `branch_id`, `period_from`, `period_to`, `file_hash`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `nidhi_bank_export_batches` ADD CONSTRAINT `nidhi_bank_export_batches_payout_batch_id_fkey` FOREIGN KEY (`payout_batch_id`) REFERENCES `nidhi_payout_batches`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nidhi_bank_split_mappings` ADD CONSTRAINT `nidhi_bank_split_mappings_payout_attempt_id_fkey` FOREIGN KEY (`payout_attempt_id`) REFERENCES `nidhi_payout_attempts`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TRIGGER nidhi_bank_export_no_update BEFORE UPDATE ON nidhi_bank_export_batches FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_BANK_EXPORT';

CREATE TRIGGER nidhi_bank_export_no_delete BEFORE DELETE ON nidhi_bank_export_batches FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_BANK_EXPORT';

CREATE TRIGGER nidhi_bank_split_no_update BEFORE UPDATE ON nidhi_bank_split_mappings FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_BANK_SPLIT';

CREATE TRIGGER nidhi_bank_split_no_delete BEFORE DELETE ON nidhi_bank_split_mappings FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_BANK_SPLIT';

CREATE TRIGGER nidhi_tally_manifest_no_update BEFORE UPDATE ON nidhi_tally_export_manifests FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_TALLY_MANIFEST';

CREATE TRIGGER nidhi_tally_manifest_no_delete BEFORE DELETE ON nidhi_tally_export_manifests FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_TALLY_MANIFEST';
