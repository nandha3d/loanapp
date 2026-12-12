-- CreateTable
CREATE TABLE `nidhi_onboarding_cases` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `case_ref` VARCHAR(48) NOT NULL,
    `kind` VARCHAR(24) NOT NULL,
    `stage` VARCHAR(32) NOT NULL DEFAULT 'DRAFT',
    `active_customer_id` VARCHAR(191) NULL,
    `customer_id` VARCHAR(191) NULL,
    `member_id` VARCHAR(128) NULL,
    `maker_id` VARCHAR(191) NOT NULL,
    `person_name` VARCHAR(191) NOT NULL DEFAULT '',
    `revision_no` INTEGER NOT NULL DEFAULT 1,
    `version` INTEGER NOT NULL DEFAULT 1,
    `workflow_id` VARCHAR(128) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `nidhi_onboarding_cases_active_customer_id_key`(`active_customer_id`),
    UNIQUE INDEX `nidhi_onboarding_cases_workflow_id_key`(`workflow_id`),
    INDEX `nidhi_onboarding_stage_idx`(`tenant_id`, `app_type`, `branch_id`, `stage`, `id`),
    INDEX `nidhi_onboarding_customer_idx`(`tenant_id`, `app_type`, `branch_id`, `customer_id`, `id`),
    UNIQUE INDEX `nidhi_onboarding_reference_key`(`tenant_id`, `app_type`, `branch_id`, `case_ref`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_onboarding_revisions` (
    `id` VARCHAR(128) NOT NULL,
    `case_id` VARCHAR(128) NOT NULL,
    `number` INTEGER NOT NULL,
    `data` JSON NOT NULL,
    `policy_id` VARCHAR(191) NULL,
    `policy_digest` CHAR(64) NULL,
    `terms_id` VARCHAR(128) NULL,
    `snapshot_digest` CHAR(64) NULL,
    `submitted_at` DATETIME(3) NULL,
    `submitted_by` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `nidhi_onboarding_revision_key`(`case_id`, `number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_onboarding_documents` (
    `id` VARCHAR(128) NOT NULL,
    `revision_id` VARCHAR(128) NOT NULL,
    `requirement` VARCHAR(32) NOT NULL,
    `document_type` VARCHAR(32) NOT NULL,
    `reference` TEXT NULL,
    `expires_on` VARCHAR(10) NULL,
    `evidence_id` VARCHAR(128) NOT NULL,
    `evidence_digest` CHAR(64) NOT NULL,
    `evidence_version` VARCHAR(64) NOT NULL,
    `file_name` VARCHAR(150) NOT NULL,
    `scanner` VARCHAR(48) NOT NULL,
    `scanned_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `nidhi_onboarding_document_slot_key`(`revision_id`, `requirement`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_onboarding_screenings` (
    `id` VARCHAR(128) NOT NULL,
    `revision_id` VARCHAR(128) NOT NULL,
    `identity_digest` CHAR(64) NOT NULL,
    `candidates` JSON NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `nidhi_onboarding_screening_idx`(`revision_id`, `created_at`, `id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_onboarding_events` (
    `id` VARCHAR(128) NOT NULL,
    `case_id` VARCHAR(128) NOT NULL,
    `revision_id` VARCHAR(128) NOT NULL,
    `action` VARCHAR(48) NOT NULL,
    `actor_id` VARCHAR(191) NOT NULL,
    `actor_role` VARCHAR(32) NOT NULL,
    `command_key` VARCHAR(64) NULL,
    `command_hash` CHAR(64) NULL,
    `detail` JSON NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `nidhi_onboarding_event_idx`(`revision_id`, `action`, `created_at`),
    UNIQUE INDEX `nidhi_onboarding_command_key`(`case_id`, `command_key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `nidhi_onboarding_cases` ADD CONSTRAINT `nidhi_onboarding_cases_customer_id_fkey` FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `nidhi_onboarding_cases` ADD CONSTRAINT `nidhi_onboarding_cases_member_id_fkey` FOREIGN KEY (`member_id`) REFERENCES `nidhi_member_profiles`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `nidhi_onboarding_cases` ADD CONSTRAINT `nidhi_onboarding_cases_workflow_id_fkey` FOREIGN KEY (`workflow_id`) REFERENCES `nidhi_workflow_requests`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `nidhi_onboarding_revisions` ADD CONSTRAINT `nidhi_onboarding_revisions_case_id_fkey` FOREIGN KEY (`case_id`) REFERENCES `nidhi_onboarding_cases`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `nidhi_onboarding_documents` ADD CONSTRAINT `nidhi_onboarding_documents_revision_id_fkey` FOREIGN KEY (`revision_id`) REFERENCES `nidhi_onboarding_revisions`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `nidhi_onboarding_documents` ADD CONSTRAINT `nidhi_onboarding_documents_evidence_id_fkey` FOREIGN KEY (`evidence_id`) REFERENCES `nidhi_encrypted_evidence`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `nidhi_onboarding_screenings` ADD CONSTRAINT `nidhi_onboarding_screenings_revision_id_fkey` FOREIGN KEY (`revision_id`) REFERENCES `nidhi_onboarding_revisions`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `nidhi_onboarding_events` ADD CONSTRAINT `nidhi_onboarding_events_case_id_fkey` FOREIGN KEY (`case_id`) REFERENCES `nidhi_onboarding_cases`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `nidhi_onboarding_events` ADD CONSTRAINT `nidhi_onboarding_events_revision_id_fkey` FOREIGN KEY (`revision_id`) REFERENCES `nidhi_onboarding_revisions`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;


-- A frozen revision and its linked slots are immutable. Correct them through a successor revision.
CREATE TRIGGER nidhi_onboarding_revision_immutable
BEFORE UPDATE ON nidhi_onboarding_revisions FOR EACH ROW
BEGIN
  IF OLD.submitted_at IS NOT NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'NIDHI_ONBOARDING_REVISION_IMMUTABLE';
  END IF;
END;

CREATE TRIGGER nidhi_onboarding_document_closed_insert
BEFORE INSERT ON nidhi_onboarding_documents FOR EACH ROW
BEGIN
  IF EXISTS (SELECT 1 FROM nidhi_onboarding_revisions WHERE id = NEW.revision_id AND submitted_at IS NOT NULL) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'NIDHI_ONBOARDING_REVISION_IMMUTABLE';
  END IF;
END;

CREATE TRIGGER nidhi_onboarding_document_closed_update
BEFORE UPDATE ON nidhi_onboarding_documents FOR EACH ROW
BEGIN
  IF EXISTS (SELECT 1 FROM nidhi_onboarding_revisions WHERE id IN (OLD.revision_id, NEW.revision_id) AND submitted_at IS NOT NULL) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'NIDHI_ONBOARDING_REVISION_IMMUTABLE';
  END IF;
END;

CREATE TRIGGER nidhi_onboarding_document_closed_delete
BEFORE DELETE ON nidhi_onboarding_documents FOR EACH ROW
BEGIN
  IF EXISTS (SELECT 1 FROM nidhi_onboarding_revisions WHERE id = OLD.revision_id AND submitted_at IS NOT NULL) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'NIDHI_ONBOARDING_REVISION_IMMUTABLE';
  END IF;
END;

CREATE TRIGGER nidhi_onboarding_event_no_update BEFORE UPDATE ON nidhi_onboarding_events FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'NIDHI_ONBOARDING_EVENT_IMMUTABLE';

CREATE TRIGGER nidhi_onboarding_event_no_delete BEFORE DELETE ON nidhi_onboarding_events FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'NIDHI_ONBOARDING_EVENT_IMMUTABLE';

CREATE TRIGGER nidhi_onboarding_screening_no_update BEFORE UPDATE ON nidhi_onboarding_screenings FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'NIDHI_ONBOARDING_SCREENING_IMMUTABLE';

CREATE TRIGGER nidhi_onboarding_screening_no_delete BEFORE DELETE ON nidhi_onboarding_screenings FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'NIDHI_ONBOARDING_SCREENING_IMMUTABLE';
