-- CreateTable
CREATE TABLE `nidhi_deposit_accrual_corrections` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `account_id` VARCHAR(128) NOT NULL,
    `request_key` VARCHAR(128) NOT NULL,
    `correction_type` VARCHAR(32) NOT NULL,
    `business_date` DATE NOT NULL,
    `value_date` DATE NOT NULL,
    `reason` VARCHAR(500) NOT NULL,
    `source_contribution_id` VARCHAR(128) NULL,
    `reversed_contribution_id` VARCHAR(128) NULL,
    `impacted_from` DATE NOT NULL,
    `impacted_through` DATE NOT NULL,
    `prior_accrued_total` DECIMAL(18, 2) NOT NULL,
    `recomputed_accrued_total` DECIMAL(18, 2) NOT NULL,
    `net_delta` DECIMAL(18, 2) NOT NULL,
    `quote_hash` CHAR(64) NOT NULL,
    `policy_version_id` VARCHAR(191) NOT NULL,
    `maker_id` VARCHAR(191) NOT NULL,
    `checker_id` VARCHAR(191) NOT NULL,
    `approval_decision_id` VARCHAR(191) NOT NULL,
    `adjustment_event_id` VARCHAR(191) NULL,
    `status` VARCHAR(32) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `nidhi_deposit_accrual_corrections_source_contribution_id_key`(`source_contribution_id`),
    UNIQUE INDEX `nidhi_deposit_accrual_corrections_reversed_contribution_id_key`(`reversed_contribution_id`),
    UNIQUE INDEX `nidhi_deposit_accrual_corrections_approval_decision_id_key`(`approval_decision_id`),
    UNIQUE INDEX `nidhi_deposit_accrual_corrections_adjustment_event_id_key`(`adjustment_event_id`),
    INDEX `nidhi_accrual_correction_account_idx`(`tenant_id`, `app_type`, `branch_id`, `account_id`, `created_at`),
    UNIQUE INDEX `nidhi_accrual_correction_request_key`(`tenant_id`, `app_type`, `branch_id`, `account_id`, `request_key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_deposit_accrual_revisions` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `account_id` VARCHAR(128) NOT NULL,
    `through` DATE NOT NULL,
    `revision` INTEGER NOT NULL,
    `correction_id` VARCHAR(128) NOT NULL,
    `supersedes_event_id` VARCHAR(191) NULL,
    `effective_amount` DECIMAL(18, 2) NOT NULL,
    `delta_amount` DECIMAL(18, 2) NOT NULL,
    `event_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `nidhi_accrual_revision_lookup_idx`(`tenant_id`, `app_type`, `branch_id`, `account_id`, `through`),
    UNIQUE INDEX `nidhi_accrual_revision_key`(`tenant_id`, `app_type`, `branch_id`, `account_id`, `through`, `revision`),
    UNIQUE INDEX `nidhi_accrual_revision_correction_cutoff_key`(`correction_id`, `through`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `nidhi_deposit_accrual_corrections` ADD CONSTRAINT `nidhi_deposit_accrual_corrections_tenant_id_app_type_branch_fkey` FOREIGN KEY (`tenant_id`, `app_type`, `branch_id`, `account_id`) REFERENCES `nidhi_deposit_accounts`(`tenant_id`, `app_type`, `branch_id`, `id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nidhi_deposit_accrual_corrections` ADD CONSTRAINT `nidhi_deposit_accrual_corrections_adjustment_event_id_fkey` FOREIGN KEY (`adjustment_event_id`) REFERENCES `nidhi_financial_events`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nidhi_deposit_accrual_revisions` ADD CONSTRAINT `nidhi_deposit_accrual_revisions_tenant_id_app_type_branch_i_fkey` FOREIGN KEY (`tenant_id`, `app_type`, `branch_id`, `account_id`) REFERENCES `nidhi_deposit_accounts`(`tenant_id`, `app_type`, `branch_id`, `id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nidhi_deposit_accrual_revisions` ADD CONSTRAINT `nidhi_deposit_accrual_revisions_correction_id_fkey` FOREIGN KEY (`correction_id`) REFERENCES `nidhi_deposit_accrual_corrections`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nidhi_deposit_accrual_revisions` ADD CONSTRAINT `nidhi_deposit_accrual_revisions_event_id_fkey` FOREIGN KEY (`event_id`) REFERENCES `nidhi_financial_events`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nidhi_deposit_accrual_revisions` ADD CONSTRAINT `nidhi_deposit_accrual_revisions_supersedes_event_id_fkey` FOREIGN KEY (`supersedes_event_id`) REFERENCES `nidhi_financial_events`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TRIGGER nidhi_deposit_accrual_correction_no_update BEFORE UPDATE ON nidhi_deposit_accrual_corrections FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_ACCRUAL_CORRECTION';

CREATE TRIGGER nidhi_deposit_accrual_correction_no_delete BEFORE DELETE ON nidhi_deposit_accrual_corrections FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_ACCRUAL_CORRECTION';

CREATE TRIGGER nidhi_deposit_accrual_revision_no_update BEFORE UPDATE ON nidhi_deposit_accrual_revisions FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_ACCRUAL_REVISION';

CREATE TRIGGER nidhi_deposit_accrual_revision_no_delete BEFORE DELETE ON nidhi_deposit_accrual_revisions FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_ACCRUAL_REVISION';
