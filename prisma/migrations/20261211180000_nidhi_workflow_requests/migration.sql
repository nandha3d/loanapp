-- CreateTable
CREATE TABLE `nidhi_workflow_requests` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `operation_kind` VARCHAR(64) NOT NULL,
    `business_ref` VARCHAR(128) NOT NULL,
    `subject_ref` VARCHAR(128) NOT NULL,
    `subject_label` VARCHAR(191) NOT NULL,
    `member_name` VARCHAR(191) NULL,
    `amount` DECIMAL(18, 2) NULL,
    `currency` VARCHAR(8) NOT NULL DEFAULT 'INR',
    `stage` VARCHAR(32) NOT NULL DEFAULT 'DRAFT',
    `execution_status` VARCHAR(32) NOT NULL DEFAULT 'NOT_STARTED',
    `revision` INTEGER NOT NULL DEFAULT 1,
    `idempotency_key` VARCHAR(128) NULL,
    `payload_hash` CHAR(64) NOT NULL,
    `payload_json` JSON NOT NULL,
    `checks_json` JSON NOT NULL,
    `quote_json` JSON NULL,
    `policy_version_id` VARCHAR(191) NULL,
    `evidence_artifact_ids` JSON NULL,
    `policy_evidence_id` VARCHAR(191) NULL,
    `policy_review_id` VARCHAR(191) NULL,
    `policy_decision_id` VARCHAR(191) NULL,
    `approval_request_id` VARCHAR(191) NULL,
    `financial_event_id` VARCHAR(191) NULL,
    `maker_id` VARCHAR(191) NOT NULL,
    `checker_id` VARCHAR(191) NULL,
    `assigned_to_id` VARCHAR(191) NULL,
    `return_reason` VARCHAR(500) NULL,
    `review_notes` VARCHAR(500) NULL,
    `remediation_path` VARCHAR(255) NULL,
    `correlation_id` VARCHAR(128) NOT NULL,
    `expires_at` DATETIME(3) NULL,
    `submitted_at` DATETIME(3) NULL,
    `reviewed_at` DATETIME(3) NULL,
    `executed_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `nidhi_workflow_idempotency_key`(`tenant_id`, `app_type`, `branch_id`, `idempotency_key`),
    INDEX `nidhi_workflow_stage_idx`(`tenant_id`, `app_type`, `branch_id`, `stage`),
    INDEX `nidhi_workflow_subject_idx`(`tenant_id`, `app_type`, `branch_id`, `subject_ref`),
    INDEX `nidhi_workflow_maker_idx`(`tenant_id`, `app_type`, `maker_id`, `stage`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_workflow_revisions` (
    `id` VARCHAR(128) NOT NULL,
    `request_id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `revision` INTEGER NOT NULL,
    `event_type` VARCHAR(48) NOT NULL,
    `actor_id` VARCHAR(191) NOT NULL,
    `actor_role` VARCHAR(32) NOT NULL,
    `payload_hash` CHAR(64) NOT NULL,
    `snapshot_json` JSON NOT NULL,
    `notes` VARCHAR(500) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `nidhi_workflow_rev_idx`(`request_id`, `revision`),
    INDEX `nidhi_workflow_rev_scope_idx`(`tenant_id`, `app_type`, `branch_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `nidhi_workflow_revisions` ADD CONSTRAINT `nidhi_workflow_revisions_request_id_fkey` FOREIGN KEY (`request_id`) REFERENCES `nidhi_workflow_requests`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;
