-- AlterTable: additive fields for member-based nominee revision lifecycle & minor/guardian/identity details
ALTER TABLE `nidhi_member_nominees`
    ADD COLUMN `nomination_ref` VARCHAR(64) NULL,
    ADD COLUMN `revision_number` INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN `status` VARCHAR(32) NOT NULL DEFAULT 'DRAFT',
    ADD COLUMN `scope_type` VARCHAR(24) NOT NULL DEFAULT 'MEMBER',
    ADD COLUMN `deposit_account_id` VARCHAR(128) NULL,
    ADD COLUMN `nominee_name` VARCHAR(191) NULL,
    ADD COLUMN `date_of_birth` DATE NULL,
    ADD COLUMN `contact_phone` VARCHAR(32) NULL,
    ADD COLUMN `contact_email` VARCHAR(191) NULL,
    ADD COLUMN `contact_address` VARCHAR(255) NULL,
    ADD COLUMN `identity_type` VARCHAR(32) NULL,
    ADD COLUMN `identity_ref` TEXT NULL,
    ADD COLUMN `is_minor` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `guardian_name` VARCHAR(191) NULL,
    ADD COLUMN `guardian_relation` VARCHAR(64) NULL,
    ADD COLUMN `guardian_dob` DATE NULL,
    ADD COLUMN `guardian_phone` VARCHAR(32) NULL,
    ADD COLUMN `guardian_identity_type` VARCHAR(32) NULL,
    ADD COLUMN `guardian_identity_ref` TEXT NULL,
    ADD COLUMN `declaration_accepted` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `onboarding_case_id` VARCHAR(128) NULL,
    ADD COLUMN `workflow_request_id` VARCHAR(128) NULL,
    ADD COLUMN `review_notes` VARCHAR(500) NULL,
    ADD COLUMN `return_reason` VARCHAR(500) NULL,
    ADD COLUMN `reviewed_by_id` VARCHAR(191) NULL,
    ADD COLUMN `reviewed_at` DATETIME(3) NULL,
    ADD COLUMN `superseded_at` DATETIME(3) NULL,
    ADD COLUMN `superseded_by_revision` VARCHAR(191) NULL,
    ADD COLUMN `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    ADD COLUMN `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3);

-- CreateIndex
CREATE INDEX `nidhi_nominee_status_idx` ON `nidhi_member_nominees`(`tenant_id`, `app_type`, `branch_id`, `member_profile_id`, `status`);

-- Backfill status for pre-existing nominee rows so verified revisions remain effective
UPDATE `nidhi_member_nominees`
SET `status` = CASE WHEN `verified_at` IS NOT NULL THEN 'VERIFIED' ELSE 'SUBMITTED' END
WHERE `status` = 'DRAFT';

-- CreateTable: unified nominee document and evidence links (non-duplicating reuse + purpose binding)
CREATE TABLE `nidhi_nominee_evidence_links` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `member_profile_id` VARCHAR(128) NOT NULL,
    `revision` VARCHAR(64) NOT NULL,
    `nomination_ref` VARCHAR(64) NULL,
    `evidence_purpose` VARCHAR(40) NOT NULL,
    `person_role` VARCHAR(24) NOT NULL,
    `person_ref` VARCHAR(64) NOT NULL,
    `document_type` VARCHAR(32) NOT NULL,
    `encrypted_evidence_id` VARCHAR(128) NULL,
    `nominee_proof_id` VARCHAR(128) NULL,
    `reused_from_evidence_id` VARCHAR(128) NULL,
    `file_name` VARCHAR(150) NOT NULL,
    `mime_type` VARCHAR(32) NOT NULL,
    `size_bytes` INTEGER NOT NULL,
    `checksum_sha256` CHAR(64) NOT NULL,
    `scanner` VARCHAR(48) NOT NULL,
    `scanned_at` DATETIME(3) NOT NULL,
    `upload_status` VARCHAR(32) NOT NULL DEFAULT 'VALIDATED',
    `purpose_description` VARCHAR(255) NULL,
    `linked_by_id` VARCHAR(191) NOT NULL,
    `replaced_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `nidhi_nominee_evidence_slot_key`(`tenant_id`, `app_type`, `branch_id`, `member_profile_id`, `revision`, `evidence_purpose`, `person_ref`),
    INDEX `nidhi_nominee_evidence_rev_idx`(`tenant_id`, `app_type`, `branch_id`, `member_profile_id`, `revision`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `nidhi_nominee_evidence_links`
    ADD CONSTRAINT `nidhi_nominee_ev_member_fkey`
    FOREIGN KEY (`tenant_id`, `app_type`, `branch_id`, `member_profile_id`)
    REFERENCES `nidhi_member_profiles`(`tenant_id`, `app_type`, `branch_id`, `id`)
    ON DELETE RESTRICT ON UPDATE CASCADE;
