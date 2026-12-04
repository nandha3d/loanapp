-- CreateTable
CREATE TABLE IF NOT EXISTS `chit_statutory_deposits` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(191) NOT NULL DEFAULT 'chitfunds',
    `branch_id` VARCHAR(191) NULL,
    `chit_group_id` VARCHAR(191) NOT NULL,
    `auction_id` VARCHAR(191) NULL,
    `period_number` INTEGER NOT NULL DEFAULT 1,
    `deposit_name` VARCHAR(191) NOT NULL DEFAULT 'Foreman Statutory Security Deposit (Registrar FDR)',
    `deposit_type` VARCHAR(191) NOT NULL DEFAULT 'APPROVED_BANK_FDR',
    `bank_name` VARCHAR(191) NOT NULL DEFAULT '',
    `bank_branch` VARCHAR(191) NULL,
    `receipt_or_fdr_no` VARCHAR(191) NOT NULL,
    `registrar_office` VARCHAR(191) NULL,
    `deposit_amount` DECIMAL(14, 2) NOT NULL,
    `deposit_date` DATETIME(3) NOT NULL,
    `release_rule` VARCHAR(191) NOT NULL DEFAULT 'TWO_MONTHS',
    `eligible_release_date` DATETIME(3) NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'deposited_pledged',
    `released_at` DATETIME(3) NULL,
    `release_order_no` VARCHAR(191) NULL,
    `released_amount` DECIMAL(14, 2) NULL,
    `credited_to_company_ledger` BOOLEAN NOT NULL DEFAULT false,
    `notes` TEXT NULL,
    `created_by` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `chit_statutory_deposits_tenant_id_app_type_branch_id_status_idx`(`tenant_id`, `app_type`, `branch_id`, `status`),
    INDEX `chit_statutory_deposits_chit_group_id_period_number_idx`(`chit_group_id`, `period_number`),
    UNIQUE INDEX `chit_statutory_deposits_chit_group_id_period_number_receipt__key`(`chit_group_id`, `period_number`, `receipt_or_fdr_no`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `chit_statutory_deposits` ADD CONSTRAINT `chit_statutory_deposits_chit_group_id_fkey` FOREIGN KEY (`chit_group_id`) REFERENCES `chit_groups`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
