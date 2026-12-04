-- CreateTable
CREATE TABLE `nidhi_deposit_installments` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `account_id` VARCHAR(128) NOT NULL,
    `sequence` INTEGER NOT NULL,
    `due_date` DATE NOT NULL,
    `amount` DECIMAL(18, 2) NOT NULL,

    INDEX `nidhi_deposit_installments_due_idx`(`tenant_id`, `app_type`, `branch_id`, `due_date`, `account_id`),
    UNIQUE INDEX `nidhi_deposit_schedule_sequence_key`(`tenant_id`, `app_type`, `branch_id`, `account_id`, `sequence`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_deposit_allocations` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `contribution_id` VARCHAR(128) NOT NULL,
    `installment_id` VARCHAR(128) NOT NULL,
    `amount` DECIMAL(18, 2) NOT NULL,

    INDEX `nidhi_deposit_allocation_due_idx`(`tenant_id`, `app_type`, `branch_id`, `installment_id`),
    UNIQUE INDEX `nidhi_deposit_allocation_source_key`(`tenant_id`, `app_type`, `branch_id`, `contribution_id`, `installment_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `nidhi_deposit_installments` ADD CONSTRAINT `nidhi_deposit_installments_tenant_id_app_type_branch_id_acc_fkey` FOREIGN KEY (`tenant_id`, `app_type`, `branch_id`, `account_id`) REFERENCES `nidhi_deposit_accounts`(`tenant_id`, `app_type`, `branch_id`, `id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nidhi_deposit_allocations` ADD CONSTRAINT `nidhi_deposit_allocations_contribution_id_fkey` FOREIGN KEY (`contribution_id`) REFERENCES `nidhi_deposit_contributions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nidhi_deposit_allocations` ADD CONSTRAINT `nidhi_deposit_allocations_installment_id_fkey` FOREIGN KEY (`installment_id`) REFERENCES `nidhi_deposit_installments`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;


CREATE TRIGGER nidhi_deposit_installment_no_update BEFORE UPDATE ON nidhi_deposit_installments FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_RD_SCHEDULE';

CREATE TRIGGER nidhi_deposit_installment_no_delete BEFORE DELETE ON nidhi_deposit_installments FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_RD_SCHEDULE';

CREATE TRIGGER nidhi_deposit_allocation_no_update BEFORE UPDATE ON nidhi_deposit_allocations FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_RD_ALLOCATION';

CREATE TRIGGER nidhi_deposit_allocation_no_delete BEFORE DELETE ON nidhi_deposit_allocations FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_RD_ALLOCATION';
