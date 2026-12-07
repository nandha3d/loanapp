-- CreateTable
CREATE TABLE `nidhi_teller_sessions` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `business_date` DATE NOT NULL,
    `teller_user_id` VARCHAR(191) NOT NULL,
    `branch_cash_account_id` VARCHAR(191) NOT NULL,
    `opening_balance` DECIMAL(18, 2) NOT NULL,
    `derived_receipts_in` DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `derived_disbursals_out` DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `derived_expected_closing` DECIMAL(18, 2) NOT NULL DEFAULT 0.00,
    `counted_closing` DECIMAL(18, 2) NULL,
    `variance` DECIMAL(18, 2) NULL,
    `receipt_count` INTEGER NOT NULL DEFAULT 0,
    `denomination_counts_json` JSON NULL,
    `status` VARCHAR(32) NOT NULL DEFAULT 'OPEN',
    `opened_by_id` VARCHAR(191) NOT NULL,
    `opened_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `maker_id` VARCHAR(191) NULL,
    `checker_id` VARCHAR(191) NULL,
    `close_decision_id` VARCHAR(191) NULL,
    `day_closing_log_id` VARCHAR(191) NULL,
    `closed_at` DATETIME(3) NULL,

    UNIQUE INDEX `nidhi_teller_session_close_dec_key`(`close_decision_id`),
    UNIQUE INDEX `nidhi_teller_session_day_log_key`(`day_closing_log_id`),
    UNIQUE INDEX `nidhi_teller_session_day_key`(`tenant_id`, `app_type`, `branch_id`, `business_date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_teller_movements` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `teller_session_id` VARCHAR(128) NOT NULL,
    `business_date` DATE NOT NULL,
    `event_id` VARCHAR(191) NOT NULL,
    `direction` VARCHAR(8) NOT NULL,
    `amount` DECIMAL(18, 2) NOT NULL,
    `balance_before` DECIMAL(18, 2) NOT NULL,
    `balance_after` DECIMAL(18, 2) NOT NULL,
    `actor_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `nidhi_teller_movement_event_key`(`tenant_id`, `app_type`, `event_id`),
    INDEX `nidhi_teller_movement_day_idx`(`tenant_id`, `app_type`, `branch_id`, `business_date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_collection_receipts` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `member_profile_id` VARCHAR(128) NOT NULL,
    `customer_id` VARCHAR(191) NOT NULL,
    `collector_id` VARCHAR(191) NOT NULL,
    `teller_session_id` VARCHAR(128) NULL,
    `request_id` VARCHAR(128) NOT NULL,
    `receipt_ref` VARCHAR(64) NOT NULL,
    `collection_date` DATE NOT NULL,
    `payment_mode` VARCHAR(32) NOT NULL,
    `total_amount` DECIMAL(18, 2) NOT NULL,
    `intent_hash` CHAR(64) NOT NULL,
    `status` VARCHAR(32) NOT NULL DEFAULT 'POSTED',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `nidhi_collection_receipt_req_key`(`tenant_id`, `app_type`, `branch_id`, `request_id`),
    UNIQUE INDEX `nidhi_collection_receipt_ref_key`(`tenant_id`, `app_type`, `receipt_ref`),
    INDEX `nidhi_collection_receipt_member_idx`(`tenant_id`, `app_type`, `branch_id`, `member_profile_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_collection_receipt_items` (
    `id` VARCHAR(128) NOT NULL,
    `receipt_id` VARCHAR(128) NOT NULL,
    `target_type` VARCHAR(32) NOT NULL,
    `target_id` VARCHAR(128) NOT NULL,
    `request_key` VARCHAR(128) NOT NULL,
    `amount` DECIMAL(18, 2) NOT NULL,
    `principal_amt` DECIMAL(18, 2) NOT NULL,
    `interest_amt` DECIMAL(18, 2) NOT NULL,
    `penalty_amt` DECIMAL(18, 2) NOT NULL,
    `event_id` VARCHAR(191) NOT NULL,
    `decision_id` VARCHAR(191) NOT NULL,

    UNIQUE INDEX `nidhi_collection_receipt_item_target_key`(`receipt_id`, `target_type`, `target_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `nidhi_teller_movements` ADD CONSTRAINT `nidhi_teller_movements_teller_session_id_fkey` FOREIGN KEY (`teller_session_id`) REFERENCES `nidhi_teller_sessions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nidhi_collection_receipts` ADD CONSTRAINT `nidhi_collection_receipts_teller_session_id_fkey` FOREIGN KEY (`teller_session_id`) REFERENCES `nidhi_teller_sessions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nidhi_collection_receipt_items` ADD CONSTRAINT `nidhi_collection_receipt_items_receipt_id_fkey` FOREIGN KEY (`receipt_id`) REFERENCES `nidhi_collection_receipts`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TRIGGER nidhi_teller_movement_no_update BEFORE UPDATE ON nidhi_teller_movements FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_TELLER_MOVEMENT';

CREATE TRIGGER nidhi_teller_movement_no_delete BEFORE DELETE ON nidhi_teller_movements FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_TELLER_MOVEMENT';

CREATE TRIGGER nidhi_collection_receipt_no_delete BEFORE DELETE ON nidhi_collection_receipts FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_COLLECTION_RECEIPT';
