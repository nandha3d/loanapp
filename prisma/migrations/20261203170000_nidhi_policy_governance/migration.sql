-- CreateTable
CREATE TABLE `nidhi_policy_versions` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(191) NOT NULL,
    `version_code` VARCHAR(191) NOT NULL,
    `legal_entity_ref` VARCHAR(191) NOT NULL,
    `legal_regime` VARCHAR(191) NOT NULL,
    `source_register` JSON NOT NULL,
    `evidence_hash` CHAR(64) NOT NULL,
    `applies_from` DATETIME(3) NOT NULL,
    `applies_until` DATETIME(3) NOT NULL,
    `maker_id` VARCHAR(191) NOT NULL,
    `maker_branch_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `nidhi_policy_versions_tenant_id_app_type_applies_from_applie_idx`(`tenant_id`, `app_type`, `applies_from`, `applies_until`),
    UNIQUE INDEX `nidhi_policy_versions_tenant_id_app_type_id_key`(`tenant_id`, `app_type`, `id`),
    UNIQUE INDEX `nidhi_policy_versions_tenant_id_app_type_version_code_key`(`tenant_id`, `app_type`, `version_code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_policy_approvals` (
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(191) NOT NULL,
    `version_id` VARCHAR(191) NOT NULL,
    `checker_id` VARCHAR(191) NOT NULL,
    `checker_branch_id` VARCHAR(191) NOT NULL,
    `signed_evidence_hash` CHAR(64) NOT NULL,
    `approved_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`tenant_id`, `app_type`, `version_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_policy_decisions` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(191) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `actor_id` VARCHAR(191) NOT NULL,
    `subject_ref` VARCHAR(191) NOT NULL,
    `decision_ref` VARCHAR(191) NOT NULL,
    `command` VARCHAR(191) NOT NULL,
    `input_hash` CHAR(64) NOT NULL,
    `evaluation` JSON NOT NULL,
    `evaluated_at` DATETIME(3) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `nidhi_policy_decisions_tenant_id_app_type_branch_id_subject__idx`(`tenant_id`, `app_type`, `branch_id`, `subject_ref`),
    UNIQUE INDEX `nidhi_policy_decisions_tenant_id_app_type_branch_id_decision_key`(`tenant_id`, `app_type`, `branch_id`, `decision_ref`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `nidhi_policy_versions` ADD CONSTRAINT `nidhi_policy_versions_tenant_id_fkey` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `nidhi_policy_approvals` ADD CONSTRAINT `nidhi_policy_approvals_tenant_id_app_type_version_id_fkey` FOREIGN KEY (`tenant_id`, `app_type`, `version_id`) REFERENCES `nidhi_policy_versions`(`tenant_id`, `app_type`, `id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `nidhi_policy_decisions` ADD CONSTRAINT `nidhi_policy_decisions_tenant_id_fkey` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;


-- Preserve approved evidence and decision history even when writes bypass the Prisma service.
CREATE TRIGGER nidhi_policy_version_no_update BEFORE UPDATE ON nidhi_policy_versions FOR EACH ROW
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_POLICY_VERSION';
CREATE TRIGGER nidhi_policy_version_no_delete BEFORE DELETE ON nidhi_policy_versions FOR EACH ROW
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_POLICY_VERSION';
CREATE TRIGGER nidhi_policy_approval_no_update BEFORE UPDATE ON nidhi_policy_approvals FOR EACH ROW
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_POLICY_APPROVAL';
CREATE TRIGGER nidhi_policy_approval_no_delete BEFORE DELETE ON nidhi_policy_approvals FOR EACH ROW
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_POLICY_APPROVAL';
CREATE TRIGGER nidhi_policy_decision_no_update BEFORE UPDATE ON nidhi_policy_decisions FOR EACH ROW
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_POLICY_DECISION';
CREATE TRIGGER nidhi_policy_decision_no_delete BEFORE DELETE ON nidhi_policy_decisions FOR EACH ROW
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_POLICY_DECISION';
