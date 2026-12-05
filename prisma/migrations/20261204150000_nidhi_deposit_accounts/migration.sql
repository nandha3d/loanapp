-- CreateTable
CREATE TABLE `nidhi_deposit_accounts` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `member_profile_id` VARCHAR(128) NOT NULL,
    `product_version_id` VARCHAR(128) NOT NULL,
    `share_terms_id` VARCHAR(128) NOT NULL,
    `eligible_share_count` INTEGER NOT NULL,
    `account_number` VARCHAR(128) NOT NULL,
    `request_key` VARCHAR(128) NOT NULL,
    `kind` VARCHAR(2) NOT NULL,
    `status` VARCHAR(191) NOT NULL,
    `opened_on` DATE NOT NULL,
    `maturity_date` DATE NOT NULL,
    `tenure_months` INTEGER NOT NULL,
    `contracted_amount` DECIMAL(18, 2) NOT NULL,
    `annual_rate` DECIMAL(9, 6) NOT NULL,
    `quote_hash` CHAR(64) NOT NULL,
    `evidence_hash` CHAR(64) NOT NULL,
    `nominee_revision` VARCHAR(191) NOT NULL,
    `maker_id` VARCHAR(191) NOT NULL,
    `checker_id` VARCHAR(191) NULL,
    `approval_decision_id` VARCHAR(191) NULL,
    `approved_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `nidhi_deposit_accounts_approval_decision_id_key`(`approval_decision_id`),
    INDEX `nidhi_deposit_maturity_idx`(`tenant_id`, `app_type`, `branch_id`, `maturity_date`, `id`),
    INDEX `nidhi_deposit_member_idx`(`tenant_id`, `app_type`, `branch_id`, `member_profile_id`, `id`),
    UNIQUE INDEX `nidhi_deposit_account_number_key`(`tenant_id`, `app_type`, `account_number`),
    UNIQUE INDEX `nidhi_deposit_account_request_key`(`tenant_id`, `app_type`, `branch_id`, `request_key`),
    UNIQUE INDEX `nidhi_deposit_account_scope_key`(`tenant_id`, `app_type`, `branch_id`, `id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_deposit_contributions` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `account_id` VARCHAR(128) NOT NULL,
    `request_key` VARCHAR(128) NOT NULL,
    `amount` DECIMAL(18, 2) NOT NULL,
    `value_date` DATE NOT NULL,
    `event_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `nidhi_deposit_contributions_event_id_key`(`event_id`),
    INDEX `nidhi_deposit_contribution_day_idx`(`tenant_id`, `app_type`, `branch_id`, `account_id`, `value_date`),
    UNIQUE INDEX `nidhi_deposit_contribution_request_key`(`tenant_id`, `app_type`, `branch_id`, `account_id`, `request_key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_deposit_accruals` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `account_id` VARCHAR(128) NOT NULL,
    `through` DATE NOT NULL,
    `amount` DECIMAL(18, 2) NOT NULL,
    `event_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `nidhi_deposit_accruals_event_id_key`(`event_id`),
    UNIQUE INDEX `nidhi_deposit_accrual_day_key`(`tenant_id`, `app_type`, `branch_id`, `account_id`, `through`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `nidhi_deposit_accounts` ADD CONSTRAINT `nidhi_deposit_accounts_tenant_id_app_type_branch_id_member__fkey` FOREIGN KEY (`tenant_id`, `app_type`, `branch_id`, `member_profile_id`) REFERENCES `nidhi_member_profiles`(`tenant_id`, `app_type`, `branch_id`, `id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nidhi_deposit_accounts` ADD CONSTRAINT `nidhi_deposit_accounts_product_version_id_fkey` FOREIGN KEY (`product_version_id`) REFERENCES `nidhi_deposit_product_versions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nidhi_deposit_contributions` ADD CONSTRAINT `nidhi_deposit_contributions_tenant_id_app_type_branch_id_ac_fkey` FOREIGN KEY (`tenant_id`, `app_type`, `branch_id`, `account_id`) REFERENCES `nidhi_deposit_accounts`(`tenant_id`, `app_type`, `branch_id`, `id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nidhi_deposit_contributions` ADD CONSTRAINT `nidhi_deposit_contributions_event_id_fkey` FOREIGN KEY (`event_id`) REFERENCES `nidhi_financial_events`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nidhi_deposit_accruals` ADD CONSTRAINT `nidhi_deposit_accruals_tenant_id_app_type_branch_id_account_fkey` FOREIGN KEY (`tenant_id`, `app_type`, `branch_id`, `account_id`) REFERENCES `nidhi_deposit_accounts`(`tenant_id`, `app_type`, `branch_id`, `id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nidhi_deposit_accruals` ADD CONSTRAINT `nidhi_deposit_accruals_event_id_fkey` FOREIGN KEY (`event_id`) REFERENCES `nidhi_financial_events`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;


CREATE TRIGGER nidhi_deposit_account_contract_no_update BEFORE UPDATE ON nidhi_deposit_accounts FOR EACH ROW
BEGIN
  IF NOT (
    OLD.id <=> NEW.id AND OLD.tenant_id <=> NEW.tenant_id AND OLD.app_type <=> NEW.app_type AND OLD.branch_id <=> NEW.branch_id AND
    OLD.member_profile_id <=> NEW.member_profile_id AND OLD.product_version_id <=> NEW.product_version_id AND
    OLD.share_terms_id <=> NEW.share_terms_id AND OLD.eligible_share_count <=> NEW.eligible_share_count AND
    OLD.account_number <=> NEW.account_number AND OLD.request_key <=> NEW.request_key AND OLD.kind <=> NEW.kind AND
    OLD.opened_on <=> NEW.opened_on AND OLD.maturity_date <=> NEW.maturity_date AND OLD.tenure_months <=> NEW.tenure_months AND
    OLD.contracted_amount <=> NEW.contracted_amount AND OLD.annual_rate <=> NEW.annual_rate AND OLD.quote_hash <=> NEW.quote_hash AND
    OLD.evidence_hash <=> NEW.evidence_hash AND OLD.nominee_revision <=> NEW.nominee_revision AND OLD.maker_id <=> NEW.maker_id
  ) OR (OLD.approved_at IS NOT NULL AND NOT (
    OLD.approved_at <=> NEW.approved_at AND OLD.checker_id <=> NEW.checker_id AND OLD.approval_decision_id <=> NEW.approval_decision_id
  )) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_DEPOSIT_CONTRACT';
  END IF;
END;

CREATE TRIGGER nidhi_deposit_account_no_delete BEFORE DELETE ON nidhi_deposit_accounts FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_DEPOSIT_CONTRACT';

CREATE TRIGGER nidhi_deposit_contribution_no_update BEFORE UPDATE ON nidhi_deposit_contributions FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_DEPOSIT_CONTRIBUTION';

CREATE TRIGGER nidhi_deposit_contribution_no_delete BEFORE DELETE ON nidhi_deposit_contributions FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_DEPOSIT_CONTRIBUTION';

CREATE TRIGGER nidhi_deposit_accrual_no_update BEFORE UPDATE ON nidhi_deposit_accruals FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_DEPOSIT_ACCRUAL';

CREATE TRIGGER nidhi_deposit_accrual_no_delete BEFORE DELETE ON nidhi_deposit_accruals FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_DEPOSIT_ACCRUAL';
