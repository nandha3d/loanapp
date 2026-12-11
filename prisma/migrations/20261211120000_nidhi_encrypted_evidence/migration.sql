CREATE TABLE `nidhi_encrypted_evidence` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `category` VARCHAR(32) NOT NULL,
    `subject_ref` VARCHAR(128) NOT NULL,
    `revision` VARCHAR(64) NOT NULL,
    `mime_type` VARCHAR(32) NOT NULL,
    `size_bytes` INTEGER NOT NULL,
    `checksum_sha256` CHAR(64) NOT NULL,
    `encrypted_content` LONGTEXT NOT NULL,
    `legal_hold` BOOLEAN NOT NULL DEFAULT false,
    `uploaded_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    UNIQUE INDEX `nidhi_encrypted_evidence_scope_key` (`tenant_id`, `app_type`, `branch_id`, `category`, `subject_ref`, `revision`),
    INDEX `nidhi_encrypted_evidence_lookup_idx` (`tenant_id`, `app_type`, `category`, `subject_ref`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
