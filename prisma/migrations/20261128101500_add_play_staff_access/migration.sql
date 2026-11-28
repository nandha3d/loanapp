CREATE TABLE `play_staff_sessions` (
    `token_hash` CHAR(64) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `account_version` DATETIME(3) NOT NULL,
    `policy_version` VARCHAR(191) NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `revoked_at` DATETIME(3) NULL,
    INDEX `play_staff_sessions_tenant_id_user_id_idx` (`tenant_id`, `user_id`),
    INDEX `play_staff_sessions_expires_at_idx` (`expires_at`),
    PRIMARY KEY (`token_hash`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `play_staff_verifications` (
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(191) NOT NULL,
    `status` VARCHAR(191) NOT NULL,
    `jurisdiction` VARCHAR(191) NOT NULL,
    `legal_entity_ref` VARCHAR(191) NOT NULL,
    `classification` VARCHAR(191) NOT NULL,
    `evidence_ref` VARCHAR(191) NOT NULL,
    `decision_ref` VARCHAR(191) NULL,
    `capabilities` JSON NOT NULL,
    `submitted_by` VARCHAR(191) NOT NULL,
    `reviewed_by` VARCHAR(191) NULL,
    `reviewed_at` DATETIME(3) NULL,
    `valid_until` DATETIME(3) NULL,
    `revision` INTEGER NOT NULL DEFAULT 1,
    `updated_at` DATETIME(3) NOT NULL,
    PRIMARY KEY (`tenant_id`, `app_type`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
