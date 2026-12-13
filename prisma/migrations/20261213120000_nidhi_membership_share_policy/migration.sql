-- AlterTable
ALTER TABLE `nidhi_share_terms`
    ADD COLUMN `revision_number` INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN `minimum_admission_shares` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `minimum_savings_shares` INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN `share_payment_condition` VARCHAR(64) NOT NULL DEFAULT 'NONE_AT_ADMISSION',
    ADD COLUMN `effective_from` DATE NULL,
    ADD COLUMN `supersedes_id` VARCHAR(128) NULL,
    ADD COLUMN `change_summary` VARCHAR(300) NULL,
    ADD COLUMN `statutory_check_digest` CHAR(64) NULL,
    ADD COLUMN `is_synthetic_training` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3);

-- AlterIndex
DROP INDEX `nidhi_share_terms_policy_key` ON `nidhi_share_terms`;

-- CreateIndex
CREATE UNIQUE INDEX `nidhi_share_terms_policy_rev_key` ON `nidhi_share_terms`(`tenant_id`, `app_type`, `branch_id`, `policy_version_id`, `revision_number`);

-- CreateIndex
CREATE INDEX `nidhi_share_terms_active_idx` ON `nidhi_share_terms`(`tenant_id`, `app_type`, `branch_id`, `policy_version_id`, `approved_at`);

-- AlterTable
ALTER TABLE `nidhi_onboarding_cases`
    ADD COLUMN `admission_share_app_id` VARCHAR(128) NULL;

-- CreateTable
CREATE TABLE `nidhi_share_terms_events` (
    `id` VARCHAR(128) NOT NULL,
    `terms_id` VARCHAR(128) NOT NULL,
    `action` VARCHAR(32) NOT NULL,
    `actor_id` VARCHAR(191) NOT NULL,
    `actor_role` VARCHAR(32) NOT NULL,
    `remarks` VARCHAR(300) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `nidhi_share_terms_event_idx`(`terms_id`, `created_at`, `id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `nidhi_share_terms_events` ADD CONSTRAINT `nidhi_share_terms_events_terms_id_fkey` FOREIGN KEY (`terms_id`) REFERENCES `nidhi_share_terms`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- Immutable review events log for share terms
CREATE TRIGGER nidhi_share_terms_event_no_update BEFORE UPDATE ON nidhi_share_terms_events FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_SHARE_TERMS_EVENT';

CREATE TRIGGER nidhi_share_terms_event_no_delete BEFORE DELETE ON nidhi_share_terms_events FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_SHARE_TERMS_EVENT';
