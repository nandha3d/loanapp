-- CreateTable
CREATE TABLE `nidhi_member_profiles` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `customer_id` VARCHAR(191) NOT NULL,
    `member_number` VARCHAR(191) NOT NULL,
    `legacy_member_id` VARCHAR(191) NULL,
    `membership_status` VARCHAR(191) NOT NULL,
    `date_of_birth` DATE NOT NULL,
    `evidence_hash` CHAR(64) NOT NULL,
    `introducer_member_id` VARCHAR(128) NULL,
    `maker_id` VARCHAR(191) NOT NULL,
    `checker_id` VARCHAR(191) NULL,
    `decision_id` VARCHAR(191) NULL,
    `joined_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `nidhi_member_profiles_customer_id_key`(`customer_id`),
    UNIQUE INDEX `nidhi_member_profiles_decision_id_key`(`decision_id`),
    INDEX `nidhi_member_queue_idx`(`tenant_id`, `app_type`, `branch_id`, `membership_status`, `id`),
    UNIQUE INDEX `nidhi_member_number_key`(`tenant_id`, `app_type`, `member_number`),
    UNIQUE INDEX `nidhi_member_legacy_key`(`tenant_id`, `app_type`, `legacy_member_id`),
    UNIQUE INDEX `nidhi_member_scope_key`(`tenant_id`, `app_type`, `branch_id`, `id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_member_nominees` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `member_profile_id` VARCHAR(128) NOT NULL,
    `revision` VARCHAR(191) NOT NULL,
    `nominee_number` INTEGER NOT NULL,
    `relationship` VARCHAR(191) NOT NULL,
    `share_pct` DECIMAL(5, 2) NOT NULL,
    `nominee_ref` VARCHAR(191) NOT NULL,
    `guardian_ref` VARCHAR(191) NULL,
    `effective_from` DATE NOT NULL,
    `evidence_hash` CHAR(64) NOT NULL,
    `maker_id` VARCHAR(191) NOT NULL,
    `checker_id` VARCHAR(191) NULL,
    `verified_at` DATETIME(3) NULL,

    UNIQUE INDEX `nidhi_nominee_revision_key`(`tenant_id`, `app_type`, `branch_id`, `member_profile_id`, `revision`, `nominee_number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_share_terms` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `policy_version_id` VARCHAR(191) NOT NULL,
    `nominal_value` DECIMAL(18, 2) NOT NULL,
    `minimum_fd_shares` INTEGER NOT NULL,
    `minimum_rd_shares` INTEGER NOT NULL,
    `minimum_age` INTEGER NOT NULL,
    `evidence_hash` CHAR(64) NOT NULL,
    `maker_id` VARCHAR(191) NOT NULL,
    `checker_id` VARCHAR(191) NULL,
    `approved_at` DATETIME(3) NULL,

    UNIQUE INDEX `nidhi_share_terms_policy_key`(`tenant_id`, `app_type`, `branch_id`, `policy_version_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_share_applications` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `member_profile_id` VARCHAR(128) NOT NULL,
    `terms_id` VARCHAR(191) NOT NULL,
    `share_class` VARCHAR(191) NOT NULL DEFAULT 'EQUITY',
    `nominal_value` DECIMAL(18, 2) NOT NULL,
    `share_count` INTEGER NOT NULL,
    `total_amount` DECIMAL(18, 2) NOT NULL,
    `idempotency_key` VARCHAR(191) NOT NULL,
    `maker_id` VARCHAR(191) NOT NULL,
    `subscription_event_id` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `nidhi_share_applications_subscription_event_id_key`(`subscription_event_id`),
    UNIQUE INDEX `nidhi_share_application_request_key`(`tenant_id`, `app_type`, `branch_id`, `idempotency_key`),
    UNIQUE INDEX `nidhi_share_application_scope_key`(`tenant_id`, `app_type`, `branch_id`, `member_profile_id`, `id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_share_allotments` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `member_profile_id` VARCHAR(128) NOT NULL,
    `application_id` VARCHAR(128) NOT NULL,
    `share_count` INTEGER NOT NULL,
    `nominal_value` DECIMAL(18, 2) NOT NULL,
    `paid_amount` DECIMAL(18, 2) NOT NULL,
    `allotment_date` DATE NOT NULL,
    `resolution_hash` CHAR(64) NOT NULL,
    `certificate_no` VARCHAR(191) NOT NULL,
    `distinctive_from` INTEGER NOT NULL,
    `distinctive_to` INTEGER NOT NULL,
    `event_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `nidhi_share_allotments_application_id_key`(`application_id`),
    UNIQUE INDEX `nidhi_share_allotments_event_id_key`(`event_id`),
    INDEX `nidhi_share_distinctive_end_idx`(`tenant_id`, `app_type`, `distinctive_to`),
    UNIQUE INDEX `nidhi_share_allotment_application_key`(`tenant_id`, `app_type`, `branch_id`, `member_profile_id`, `application_id`),
    UNIQUE INDEX `nidhi_share_certificate_key`(`tenant_id`, `app_type`, `certificate_no`),
    UNIQUE INDEX `nidhi_share_distinctive_key`(`tenant_id`, `app_type`, `distinctive_from`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_share_transactions` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `member_profile_id` VARCHAR(128) NOT NULL,
    `txn_type` VARCHAR(191) NOT NULL,
    `share_count` INTEGER NOT NULL,
    `amount` DECIMAL(18, 2) NOT NULL,
    `event_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `nidhi_share_transactions_event_id_key`(`event_id`),
    INDEX `nidhi_share_register_idx`(`tenant_id`, `app_type`, `branch_id`, `member_profile_id`, `id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `nidhi_member_profiles` ADD CONSTRAINT `nidhi_member_profiles_customer_id_fkey` FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nidhi_member_profiles` ADD CONSTRAINT `nidhi_member_profiles_introducer_member_id_fkey` FOREIGN KEY (`introducer_member_id`) REFERENCES `nidhi_member_profiles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nidhi_member_nominees` ADD CONSTRAINT `nidhi_member_nominees_tenant_id_app_type_branch_id_member_p_fkey` FOREIGN KEY (`tenant_id`, `app_type`, `branch_id`, `member_profile_id`) REFERENCES `nidhi_member_profiles`(`tenant_id`, `app_type`, `branch_id`, `id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nidhi_share_applications` ADD CONSTRAINT `nidhi_share_applications_tenant_id_app_type_branch_id_membe_fkey` FOREIGN KEY (`tenant_id`, `app_type`, `branch_id`, `member_profile_id`) REFERENCES `nidhi_member_profiles`(`tenant_id`, `app_type`, `branch_id`, `id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nidhi_share_applications` ADD CONSTRAINT `nidhi_share_applications_terms_id_fkey` FOREIGN KEY (`terms_id`) REFERENCES `nidhi_share_terms`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nidhi_share_applications` ADD CONSTRAINT `nidhi_share_applications_subscription_event_id_fkey` FOREIGN KEY (`subscription_event_id`) REFERENCES `nidhi_financial_events`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nidhi_share_allotments` ADD CONSTRAINT `nidhi_share_allotment_member_fkey` FOREIGN KEY (`tenant_id`, `app_type`, `branch_id`, `member_profile_id`) REFERENCES `nidhi_member_profiles`(`tenant_id`, `app_type`, `branch_id`, `id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nidhi_share_allotments` ADD CONSTRAINT `nidhi_share_allotment_application_fkey` FOREIGN KEY (`tenant_id`, `app_type`, `branch_id`, `member_profile_id`, `application_id`) REFERENCES `nidhi_share_applications`(`tenant_id`, `app_type`, `branch_id`, `member_profile_id`, `id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nidhi_share_allotments` ADD CONSTRAINT `nidhi_share_allotments_event_id_fkey` FOREIGN KEY (`event_id`) REFERENCES `nidhi_financial_events`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nidhi_share_transactions` ADD CONSTRAINT `nidhi_share_transactions_tenant_id_app_type_branch_id_membe_fkey` FOREIGN KEY (`tenant_id`, `app_type`, `branch_id`, `member_profile_id`) REFERENCES `nidhi_member_profiles`(`tenant_id`, `app_type`, `branch_id`, `id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nidhi_share_transactions` ADD CONSTRAINT `nidhi_share_transactions_event_id_fkey` FOREIGN KEY (`event_id`) REFERENCES `nidhi_financial_events`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;


CREATE TRIGGER nidhi_share_register_no_update BEFORE UPDATE ON nidhi_share_transactions FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_SHARE_TRANSACTION';

CREATE TRIGGER nidhi_share_register_no_delete BEFORE DELETE ON nidhi_share_transactions FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_SHARE_TRANSACTION';

CREATE TRIGGER nidhi_share_allotment_no_update BEFORE UPDATE ON nidhi_share_allotments FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_SHARE_ALLOTMENT';

CREATE TRIGGER nidhi_share_allotment_no_delete BEFORE DELETE ON nidhi_share_allotments FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_SHARE_ALLOTMENT';

CREATE TRIGGER nidhi_share_terms_no_update BEFORE UPDATE ON nidhi_share_terms FOR EACH ROW
BEGIN
  IF OLD.approved_at IS NOT NULL OR NOT (
    OLD.id <=> NEW.id AND OLD.tenant_id <=> NEW.tenant_id AND OLD.app_type <=> NEW.app_type AND
    OLD.branch_id <=> NEW.branch_id AND OLD.policy_version_id <=> NEW.policy_version_id AND
    OLD.nominal_value <=> NEW.nominal_value AND OLD.minimum_fd_shares <=> NEW.minimum_fd_shares AND
    OLD.minimum_rd_shares <=> NEW.minimum_rd_shares AND OLD.minimum_age <=> NEW.minimum_age AND
    OLD.evidence_hash <=> NEW.evidence_hash AND OLD.maker_id <=> NEW.maker_id
  ) OR NEW.approved_at IS NULL OR NEW.checker_id IS NULL OR NEW.checker_id = OLD.maker_id THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_SHARE_TERMS';
  END IF;
END;

CREATE TRIGGER nidhi_share_terms_no_delete BEFORE DELETE ON nidhi_share_terms FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_SHARE_TERMS';
