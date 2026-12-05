-- CreateTable
CREATE TABLE `nidhi_share_certificates` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `member_profile_id` VARCHAR(128) NOT NULL,
    `allotment_id` VARCHAR(128) NOT NULL,
    `serial_number` VARCHAR(64) NOT NULL,
    `distinctive_from` INTEGER NOT NULL,
    `distinctive_to` INTEGER NOT NULL,
    `share_count` INTEGER NOT NULL,
    `template_version` VARCHAR(64) NOT NULL,
    `artifact_hash` CHAR(64) NOT NULL,
    `supersedes_id` VARCHAR(128) NULL,
    `status` VARCHAR(32) NOT NULL,
    `issued_by` VARCHAR(191) NOT NULL,
    `issued_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `nidhi_share_certificates_supersedes_id_key`(`supersedes_id`),
    INDEX `nidhi_share_certificate_member_idx`(`tenant_id`, `app_type`, `branch_id`, `member_profile_id`),
    UNIQUE INDEX `nidhi_share_certificate_serial_key`(`tenant_id`, `app_type`, `serial_number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_share_transfers` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `request_key` VARCHAR(128) NOT NULL,
    `from_member_id` VARCHAR(128) NOT NULL,
    `to_member_id` VARCHAR(128) NOT NULL,
    `shares` INTEGER NOT NULL,
    `status` VARCHAR(32) NOT NULL,
    `reason` VARCHAR(255) NOT NULL,
    `maker_id` VARCHAR(191) NOT NULL,
    `checker_id` VARCHAR(191) NOT NULL,
    `approval_decision_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `nidhi_share_transfers_approval_decision_id_key`(`approval_decision_id`),
    INDEX `nidhi_share_transfer_from_idx`(`tenant_id`, `app_type`, `branch_id`, `from_member_id`),
    UNIQUE INDEX `nidhi_share_transfer_request_key`(`tenant_id`, `app_type`, `branch_id`, `request_key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_member_exits` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `member_profile_id` VARCHAR(128) NOT NULL,
    `request_key` VARCHAR(128) NOT NULL,
    `exit_type` VARCHAR(32) NOT NULL,
    `status` VARCHAR(32) NOT NULL,
    `blocker_reason` VARCHAR(255) NULL,
    `claimant_name` VARCHAR(191) NULL,
    `evidence_hash` CHAR(64) NOT NULL,
    `maker_id` VARCHAR(191) NOT NULL,
    `checker_id` VARCHAR(191) NOT NULL,
    `approval_decision_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `nidhi_member_exits_approval_decision_id_key`(`approval_decision_id`),
    UNIQUE INDEX `nidhi_member_exit_request_key`(`tenant_id`, `app_type`, `branch_id`, `member_profile_id`, `request_key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_dividend_declarations` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `fy_code` VARCHAR(16) NOT NULL,
    `resolution_ref` VARCHAR(128) NOT NULL,
    `record_date` DATE NOT NULL,
    `distributable_profit` DECIMAL(18, 2) NOT NULL,
    `dividend_rate_pct` DECIMAL(9, 6) NOT NULL,
    `statutory_cap_pct` DECIMAL(9, 6) NOT NULL,
    `eligible_shares` INTEGER NOT NULL,
    `face_value` DECIMAL(18, 2) NOT NULL,
    `total_gross` DECIMAL(18, 2) NOT NULL,
    `status` VARCHAR(32) NOT NULL,
    `maker_id` VARCHAR(191) NOT NULL,
    `checker_id` VARCHAR(191) NOT NULL,
    `approval_decision_id` VARCHAR(191) NOT NULL,
    `declaration_event_id` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `nidhi_dividend_declarations_approval_decision_id_key`(`approval_decision_id`),
    UNIQUE INDEX `nidhi_dividend_declarations_declaration_event_id_key`(`declaration_event_id`),
    UNIQUE INDEX `nidhi_dividend_declaration_key`(`tenant_id`, `app_type`, `branch_id`, `fy_code`, `resolution_ref`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `nidhi_dividend_declarations` ADD CONSTRAINT `nidhi_dividend_declarations_declaration_event_id_fkey` FOREIGN KEY (`declaration_event_id`) REFERENCES `nidhi_financial_events`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TRIGGER nidhi_share_certificate_no_delete BEFORE DELETE ON nidhi_share_certificates FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_SHARE_CERTIFICATE';

CREATE TRIGGER nidhi_share_transfer_no_update BEFORE UPDATE ON nidhi_share_transfers FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_SHARE_TRANSFER';

CREATE TRIGGER nidhi_share_transfer_no_delete BEFORE DELETE ON nidhi_share_transfers FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_SHARE_TRANSFER';

CREATE TRIGGER nidhi_member_exit_no_update BEFORE UPDATE ON nidhi_member_exits FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_MEMBER_EXIT';

CREATE TRIGGER nidhi_member_exit_no_delete BEFORE DELETE ON nidhi_member_exits FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_MEMBER_EXIT';
