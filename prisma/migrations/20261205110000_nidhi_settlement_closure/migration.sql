-- CreateTable
CREATE TABLE `nidhi_deposit_reservations` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `account_id` VARCHAR(128) NOT NULL,
    `active_account_id` VARCHAR(128) NULL,
    `reservation_type` VARCHAR(32) NOT NULL,
    `status` VARCHAR(32) NOT NULL,
    `reference_id` VARCHAR(128) NOT NULL,
    `amount` DECIMAL(18, 2) NOT NULL,
    `expires_at` DATETIME(3) NULL,
    `maker_id` VARCHAR(191) NOT NULL,
    `checker_id` VARCHAR(191) NULL,
    `release_ref` VARCHAR(128) NULL,
    `released_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `nidhi_deposit_reservations_active_account_id_key`(`active_account_id`),
    INDEX `nidhi_deposit_reservation_lookup_idx`(`tenant_id`, `app_type`, `branch_id`, `account_id`, `status`),
    UNIQUE INDEX `nidhi_deposit_reservation_ref_key`(`tenant_id`, `app_type`, `branch_id`, `reservation_type`, `reference_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_deposit_settlements` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `account_id` VARCHAR(128) NOT NULL,
    `request_key` VARCHAR(128) NOT NULL,
    `settlement_type` VARCHAR(32) NOT NULL,
    `status` VARCHAR(32) NOT NULL,
    `requested_date` DATE NOT NULL,
    `business_date` DATE NOT NULL,
    `funded_principal` DECIMAL(18, 2) NOT NULL,
    `gross_earned_interest` DECIMAL(18, 2) NOT NULL,
    `interest_already_paid` DECIMAL(18, 2) NOT NULL,
    `excess_interest_recovery` DECIMAL(18, 2) NOT NULL,
    `tax_withheld` DECIMAL(18, 2) NOT NULL,
    `net_payable` DECIMAL(18, 2) NOT NULL,
    `eligible_rate` DECIMAL(9, 6) NOT NULL,
    `elapsed_days` INTEGER NOT NULL,
    `elapsed_months` INTEGER NOT NULL,
    `policy_version_id` VARCHAR(191) NOT NULL,
    `quote_hash` CHAR(64) NOT NULL,
    `evidence_hash` CHAR(64) NOT NULL,
    `review_reason` VARCHAR(255) NULL,
    `claimant_name` VARCHAR(191) NULL,
    `claimant_relation` VARCHAR(64) NULL,
    `nominee_revision` VARCHAR(191) NULL,
    `maker_id` VARCHAR(191) NOT NULL,
    `checker_id` VARCHAR(191) NULL,
    `approval_decision_id` VARCHAR(191) NULL,
    `liability_event_id` VARCHAR(191) NULL,
    `payout_event_id` VARCHAR(191) NULL,
    `renewed_account_id` VARCHAR(128) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `nidhi_deposit_settlements_approval_decision_id_key`(`approval_decision_id`),
    UNIQUE INDEX `nidhi_deposit_settlements_liability_event_id_key`(`liability_event_id`),
    UNIQUE INDEX `nidhi_deposit_settlements_payout_event_id_key`(`payout_event_id`),
    UNIQUE INDEX `nidhi_deposit_settlements_renewed_account_id_key`(`renewed_account_id`),
    INDEX `nidhi_deposit_settlement_status_idx`(`tenant_id`, `app_type`, `branch_id`, `status`, `requested_date`),
    UNIQUE INDEX `nidhi_deposit_settlement_request_key`(`tenant_id`, `app_type`, `branch_id`, `account_id`, `request_key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `nidhi_deposit_reservations` ADD CONSTRAINT `nidhi_deposit_reservations_tenant_id_app_type_branch_id_acc_fkey` FOREIGN KEY (`tenant_id`, `app_type`, `branch_id`, `account_id`) REFERENCES `nidhi_deposit_accounts`(`tenant_id`, `app_type`, `branch_id`, `id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nidhi_deposit_settlements` ADD CONSTRAINT `nidhi_deposit_settlements_tenant_id_app_type_branch_id_acco_fkey` FOREIGN KEY (`tenant_id`, `app_type`, `branch_id`, `account_id`) REFERENCES `nidhi_deposit_accounts`(`tenant_id`, `app_type`, `branch_id`, `id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nidhi_deposit_settlements` ADD CONSTRAINT `nidhi_deposit_settlements_renewed_account_id_fkey` FOREIGN KEY (`renewed_account_id`) REFERENCES `nidhi_deposit_accounts`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nidhi_deposit_settlements` ADD CONSTRAINT `nidhi_deposit_settlements_liability_event_id_fkey` FOREIGN KEY (`liability_event_id`) REFERENCES `nidhi_financial_events`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nidhi_deposit_settlements` ADD CONSTRAINT `nidhi_deposit_settlements_payout_event_id_fkey` FOREIGN KEY (`payout_event_id`) REFERENCES `nidhi_financial_events`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TRIGGER nidhi_deposit_reservation_no_update BEFORE UPDATE ON nidhi_deposit_reservations FOR EACH ROW
BEGIN
  IF NOT (
    OLD.id <=> NEW.id AND OLD.tenant_id <=> NEW.tenant_id AND OLD.app_type <=> NEW.app_type AND OLD.branch_id <=> NEW.branch_id AND
    OLD.account_id <=> NEW.account_id AND OLD.reservation_type <=> NEW.reservation_type AND OLD.reference_id <=> NEW.reference_id AND
    OLD.amount <=> NEW.amount AND OLD.maker_id <=> NEW.maker_id AND
    OLD.status IN ('RESERVED', 'ACTIVE')
  ) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_DEPOSIT_RESERVATION';
  END IF;
END;

CREATE TRIGGER nidhi_deposit_reservation_no_delete BEFORE DELETE ON nidhi_deposit_reservations FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_DEPOSIT_RESERVATION';

CREATE TRIGGER nidhi_deposit_settlement_no_delete BEFORE DELETE ON nidhi_deposit_settlements FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_DEPOSIT_SETTLEMENT';
