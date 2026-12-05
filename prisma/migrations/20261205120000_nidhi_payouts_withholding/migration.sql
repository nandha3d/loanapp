-- CreateTable
CREATE TABLE `nidhi_withholding_policies` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `policy_code` VARCHAR(64) NOT NULL,
    `legislation_ref` VARCHAR(191) NOT NULL,
    `residency_type` VARCHAR(32) NOT NULL,
    `threshold_amount` DECIMAL(18, 2) NOT NULL,
    `rate_pct` DECIMAL(9, 6) NOT NULL,
    `missing_pan_rate_pct` DECIMAL(9, 6) NOT NULL,
    `applies_from` DATE NOT NULL,
    `applies_until` DATE NOT NULL,
    `evidence_hash` CHAR(64) NOT NULL,
    `maker_id` VARCHAR(191) NOT NULL,
    `checker_id` VARCHAR(191) NULL,
    `approved_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `nidhi_withholding_policy_window_idx`(`tenant_id`, `app_type`, `applies_from`, `applies_until`),
    UNIQUE INDEX `nidhi_withholding_policy_code_key`(`tenant_id`, `app_type`, `policy_code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_payout_batches` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `batch_key` VARCHAR(128) NOT NULL,
    `payout_type` VARCHAR(32) NOT NULL,
    `business_date` DATE NOT NULL,
    `status` VARCHAR(32) NOT NULL,
    `total_gross` DECIMAL(18, 2) NOT NULL,
    `total_tax` DECIMAL(18, 2) NOT NULL,
    `total_net` DECIMAL(18, 2) NOT NULL,
    `item_count` INTEGER NOT NULL,
    `payload_hash` CHAR(64) NOT NULL,
    `lease_owner` VARCHAR(128) NULL,
    `lease_expires_at` DATETIME(3) NULL,
    `maker_id` VARCHAR(191) NOT NULL,
    `checker_id` VARCHAR(191) NULL,
    `approval_decision_id` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `nidhi_payout_batches_approval_decision_id_key`(`approval_decision_id`),
    INDEX `nidhi_payout_batch_status_idx`(`tenant_id`, `app_type`, `branch_id`, `status`, `business_date`),
    UNIQUE INDEX `nidhi_payout_batch_key`(`tenant_id`, `app_type`, `branch_id`, `batch_key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_payout_obligations` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `source_type` VARCHAR(32) NOT NULL,
    `source_id` VARCHAR(128) NOT NULL,
    `period_cutoff` DATE NOT NULL,
    `member_profile_id` VARCHAR(128) NOT NULL,
    `account_id` VARCHAR(128) NULL,
    `settlement_id` VARCHAR(128) NULL,
    `contract_version_id` VARCHAR(128) NOT NULL,
    `withholding_policy_id` VARCHAR(128) NULL,
    `gross_amount` DECIMAL(18, 2) NOT NULL,
    `previously_withheld` DECIMAL(18, 2) NOT NULL,
    `tax_amount` DECIMAL(18, 2) NOT NULL,
    `net_amount` DECIMAL(18, 2) NOT NULL,
    `beneficiary_snapshot` JSON NOT NULL,
    `status` VARCHAR(32) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `nidhi_payout_obligation_member_idx`(`tenant_id`, `app_type`, `member_profile_id`, `period_cutoff`),
    INDEX `nidhi_payout_obligation_status_idx`(`tenant_id`, `app_type`, `branch_id`, `status`, `period_cutoff`),
    UNIQUE INDEX `nidhi_payout_obligation_source_key`(`tenant_id`, `app_type`, `branch_id`, `source_type`, `source_id`, `period_cutoff`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_payout_attempts` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `obligation_id` VARCHAR(128) NOT NULL,
    `active_obligation_id` VARCHAR(128) NULL,
    `batch_id` VARCHAR(128) NOT NULL,
    `attempt_no` INTEGER NOT NULL,
    `gross_amount` DECIMAL(18, 2) NOT NULL,
    `tax_amount` DECIMAL(18, 2) NOT NULL,
    `net_amount` DECIMAL(18, 2) NOT NULL,
    `status` VARCHAR(32) NOT NULL,
    `bank_line_id` VARCHAR(191) NULL,
    `financial_event_id` VARCHAR(191) NULL,
    `reversal_event_id` VARCHAR(191) NULL,
    `failure_reason` VARCHAR(255) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `nidhi_payout_attempts_active_obligation_id_key`(`active_obligation_id`),
    UNIQUE INDEX `nidhi_payout_attempts_bank_line_id_key`(`bank_line_id`),
    UNIQUE INDEX `nidhi_payout_attempts_financial_event_id_key`(`financial_event_id`),
    UNIQUE INDEX `nidhi_payout_attempts_reversal_event_id_key`(`reversal_event_id`),
    INDEX `nidhi_payout_attempt_batch_idx`(`tenant_id`, `app_type`, `branch_id`, `batch_id`, `status`),
    UNIQUE INDEX `nidhi_payout_attempt_seq_key`(`obligation_id`, `attempt_no`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `nidhi_payout_obligations` ADD CONSTRAINT `nidhi_payout_obligations_tenant_id_app_type_branch_id_accou_fkey` FOREIGN KEY (`tenant_id`, `app_type`, `branch_id`, `account_id`) REFERENCES `nidhi_deposit_accounts`(`tenant_id`, `app_type`, `branch_id`, `id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nidhi_payout_obligations` ADD CONSTRAINT `nidhi_payout_obligations_withholding_policy_id_fkey` FOREIGN KEY (`withholding_policy_id`) REFERENCES `nidhi_withholding_policies`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nidhi_payout_attempts` ADD CONSTRAINT `nidhi_payout_attempts_obligation_id_fkey` FOREIGN KEY (`obligation_id`) REFERENCES `nidhi_payout_obligations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nidhi_payout_attempts` ADD CONSTRAINT `nidhi_payout_attempts_batch_id_fkey` FOREIGN KEY (`batch_id`) REFERENCES `nidhi_payout_batches`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nidhi_payout_attempts` ADD CONSTRAINT `nidhi_payout_attempts_financial_event_id_fkey` FOREIGN KEY (`financial_event_id`) REFERENCES `nidhi_financial_events`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nidhi_payout_attempts` ADD CONSTRAINT `nidhi_payout_attempts_reversal_event_id_fkey` FOREIGN KEY (`reversal_event_id`) REFERENCES `nidhi_financial_events`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TRIGGER nidhi_withholding_policy_no_update BEFORE UPDATE ON nidhi_withholding_policies FOR EACH ROW
BEGIN
  IF NOT (
    OLD.approved_at IS NULL AND NEW.approved_at IS NOT NULL AND NEW.checker_id IS NOT NULL AND
    OLD.id <=> NEW.id AND OLD.tenant_id <=> NEW.tenant_id AND OLD.app_type <=> NEW.app_type AND
    OLD.policy_code <=> NEW.policy_code AND OLD.threshold_amount <=> NEW.threshold_amount AND
    OLD.rate_pct <=> NEW.rate_pct AND OLD.evidence_hash <=> NEW.evidence_hash
  ) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_WITHHOLDING_POLICY';
  END IF;
END;

CREATE TRIGGER nidhi_withholding_policy_no_delete BEFORE DELETE ON nidhi_withholding_policies FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_WITHHOLDING_POLICY';

CREATE TRIGGER nidhi_payout_obligation_no_delete BEFORE DELETE ON nidhi_payout_obligations FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_PAYOUT_OBLIGATION';

CREATE TRIGGER nidhi_payout_attempt_no_delete BEFORE DELETE ON nidhi_payout_attempts FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_PAYOUT_ATTEMPT';
