-- CreateTable
CREATE TABLE `nidhi_lending_policy_terms` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `policy_version_id` VARCHAR(191) NOT NULL,
    `collateral_class` VARCHAR(32) NOT NULL,
    `max_ltv_pct` DECIMAL(5, 2) NOT NULL,
    `max_tenure_months` INTEGER NOT NULL,
    `max_rate_spread_pct` DECIMAL(5, 2) NOT NULL,
    `member_exposure_cap` DECIMAL(18, 2) NOT NULL,
    `max_valuation_age_days` INTEGER NOT NULL,
    `require_first_named_joint_holder` BOOLEAN NOT NULL DEFAULT true,
    `evidence_hash` CHAR(64) NOT NULL,
    `maker_id` VARCHAR(191) NOT NULL,
    `checker_id` VARCHAR(191) NULL,
    `approved_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `nidhi_lending_policy_class_key`(`tenant_id`, `app_type`, `policy_version_id`, `collateral_class`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_deposit_joint_holders` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `account_id` VARCHAR(128) NOT NULL,
    `member_profile_id` VARCHAR(128) NOT NULL,
    `holder_order` INTEGER NOT NULL,
    `is_primary` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `nidhi_deposit_joint_order_key`(`tenant_id`, `app_type`, `branch_id`, `account_id`, `holder_order`),
    UNIQUE INDEX `nidhi_deposit_joint_member_key`(`tenant_id`, `app_type`, `branch_id`, `account_id`, `member_profile_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_secured_loans` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `loan_id` VARCHAR(191) NOT NULL,
    `member_profile_id` VARCHAR(128) NOT NULL,
    `lending_terms_id` VARCHAR(128) NOT NULL,
    `collateral_class` VARCHAR(32) NOT NULL,
    `collateral_id` VARCHAR(128) NOT NULL,
    `deposit_account_id` VARCHAR(128) NULL,
    `reservation_id` VARCHAR(128) NULL,
    `gold_collateral_id` VARCHAR(191) NULL,
    `property_collateral_id` VARCHAR(191) NULL,
    `sanction_decision_id` VARCHAR(191) NOT NULL,
    `funding_decision_id` VARCHAR(191) NULL,
    `funding_event_id` VARCHAR(191) NULL,
    `closure_decision_id` VARCHAR(191) NULL,
    `closure_event_id` VARCHAR(191) NULL,
    `collateral_release_status` VARCHAR(32) NOT NULL DEFAULT 'RESERVED',
    `quote_hash` CHAR(64) NOT NULL,
    `released_at` DATETIME(3) NULL,
    `released_by_id` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `nidhi_secured_loans_loan_id_key`(`loan_id`),
    UNIQUE INDEX `nidhi_secured_loans_reservation_id_key`(`reservation_id`),
    UNIQUE INDEX `nidhi_secured_loans_gold_collateral_id_key`(`gold_collateral_id`),
    UNIQUE INDEX `nidhi_secured_loans_property_collateral_id_key`(`property_collateral_id`),
    UNIQUE INDEX `nidhi_secured_loan_sanction_dec_key`(`sanction_decision_id`),
    UNIQUE INDEX `nidhi_secured_loan_funding_dec_key`(`funding_decision_id`),
    UNIQUE INDEX `nidhi_secured_loan_funding_evt_key`(`funding_event_id`),
    UNIQUE INDEX `nidhi_secured_loan_closure_dec_key`(`closure_decision_id`),
    UNIQUE INDEX `nidhi_secured_loan_closure_evt_key`(`closure_event_id`),
    INDEX `nidhi_secured_loan_member_idx`(`tenant_id`, `app_type`, `branch_id`, `member_profile_id`),
    INDEX `nidhi_secured_loan_collateral_idx`(`tenant_id`, `app_type`, `branch_id`, `collateral_class`, `collateral_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `nidhi_lending_policy_terms` ADD CONSTRAINT `nidhi_lending_policy_terms_tenant_id_app_type_policy_versio_fkey` FOREIGN KEY (`tenant_id`, `app_type`, `policy_version_id`) REFERENCES `nidhi_policy_versions`(`tenant_id`, `app_type`, `id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `nidhi_deposit_joint_holders` ADD CONSTRAINT `nidhi_deposit_joint_holders_tenant_id_app_type_branch_id_ac_fkey` FOREIGN KEY (`tenant_id`, `app_type`, `branch_id`, `account_id`) REFERENCES `nidhi_deposit_accounts`(`tenant_id`, `app_type`, `branch_id`, `id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nidhi_secured_loans` ADD CONSTRAINT `nidhi_secured_loans_lending_terms_id_fkey` FOREIGN KEY (`lending_terms_id`) REFERENCES `nidhi_lending_policy_terms`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TRIGGER nidhi_lending_policy_terms_no_update_after_approval BEFORE UPDATE ON nidhi_lending_policy_terms FOR EACH ROW
BEGIN
  IF OLD.approved_at IS NOT NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_LENDING_POLICY_TERMS';
  END IF;
END;

CREATE TRIGGER nidhi_lending_policy_terms_no_delete BEFORE DELETE ON nidhi_lending_policy_terms FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_LENDING_POLICY_TERMS';
