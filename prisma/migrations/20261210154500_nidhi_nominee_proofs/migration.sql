CREATE TABLE `nidhi_nominee_proofs` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `member_profile_id` VARCHAR(128) NOT NULL,
    `revision` VARCHAR(191) NOT NULL,
    `mime_type` VARCHAR(32) NOT NULL,
    `size_bytes` INTEGER NOT NULL,
    `checksum_sha256` CHAR(64) NOT NULL,
    `encrypted_content` LONGTEXT NOT NULL,
    `uploaded_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    UNIQUE INDEX `nidhi_nominee_proofs_scope_key` (`tenant_id`, `app_type`, `branch_id`, `member_profile_id`, `revision`),
    PRIMARY KEY (`id`),
    CONSTRAINT `nidhi_nominee_proofs_member_fkey`
        FOREIGN KEY (`tenant_id`, `app_type`, `branch_id`, `member_profile_id`)
        REFERENCES `nidhi_member_profiles` (`tenant_id`, `app_type`, `branch_id`, `id`)
        ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
