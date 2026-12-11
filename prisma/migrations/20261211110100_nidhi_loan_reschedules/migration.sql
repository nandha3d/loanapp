ALTER TABLE `nidhi_lending_policy_terms`
    ADD COLUMN `max_reschedule_shift_days` INTEGER NULL;

CREATE TABLE `nidhi_loan_schedule_revisions` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `loan_id` VARCHAR(191) NOT NULL,
    `approval_id` VARCHAR(191) NOT NULL,
    `policy_terms_id` VARCHAR(128) NOT NULL,
    `version` INTEGER NOT NULL,
    `shift_days` INTEGER NOT NULL,
    `business_date` DATE NOT NULL,
    `maker_id` VARCHAR(191) NOT NULL,
    `checker_id` VARCHAR(191) NOT NULL,
    `reason` VARCHAR(255) NOT NULL,
    `evidence_hash` CHAR(64) NOT NULL,
    `intent_hash` CHAR(64) NOT NULL,
    `prior_schedule` JSON NOT NULL,
    `approved_schedule` JSON NOT NULL,
    `outstanding_principal` DECIMAL(12, 2) NOT NULL,
    `total_collected` DECIMAL(12, 2) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `nidhi_loan_reschedule_approval_key`(`approval_id`),
    UNIQUE INDEX `nidhi_loan_reschedule_scope_key`(`tenant_id`, `app_type`, `branch_id`, `loan_id`, `version`),
    INDEX `nidhi_loan_reschedule_loan_idx`(`loan_id`),
    INDEX `nidhi_loan_reschedule_policy_idx`(`policy_terms_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `nidhi_loan_schedule_revisions` ADD CONSTRAINT `nidhi_loan_schedule_revisions_loan_id_fkey` FOREIGN KEY (`loan_id`) REFERENCES `loans`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `nidhi_loan_schedule_revisions` ADD CONSTRAINT `nidhi_loan_schedule_revisions_approval_id_fkey` FOREIGN KEY (`approval_id`) REFERENCES `accounting_approvals`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `nidhi_loan_schedule_revisions` ADD CONSTRAINT `nidhi_loan_schedule_revisions_policy_terms_id_fkey` FOREIGN KEY (`policy_terms_id`) REFERENCES `nidhi_lending_policy_terms`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE TRIGGER nidhi_loan_schedule_revisions_no_update BEFORE UPDATE ON nidhi_loan_schedule_revisions FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_LOAN_SCHEDULE';

CREATE TRIGGER nidhi_loan_schedule_revisions_no_delete BEFORE DELETE ON nidhi_loan_schedule_revisions FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_LOAN_SCHEDULE';
