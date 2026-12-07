-- CreateTable
CREATE TABLE `nidhi_statutory_inputs` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `as_of_date` DATE NOT NULL,
    `effective_from` DATE NOT NULL,
    `effective_to` DATE NOT NULL,
    `paid_up_equity_share_capital` DECIMAL(18, 2) NOT NULL,
    `net_owned_funds` DECIMAL(18, 2) NOT NULL,
    `eligible_unencumbered_reserve` DECIMAL(18, 2) NOT NULL,
    `approved_reserve_reference_date` DATE NOT NULL,
    `npa_gross_amount` DECIMAL(18, 2) NOT NULL,
    `npa_provision_held` DECIMAL(18, 2) NOT NULL,
    `evidence_hash` CHAR(64) NOT NULL,
    `source_document_ref` VARCHAR(191) NOT NULL,
    `ca_reviewer_id` VARCHAR(191) NOT NULL,
    `cs_reviewer_id` VARCHAR(191) NULL,
    `maker_id` VARCHAR(191) NOT NULL,
    `checker_id` VARCHAR(191) NULL,
    `decision_id` VARCHAR(191) NULL,
    `approved_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `nidhi_statutory_input_dec_key`(`decision_id`),
    UNIQUE INDEX `nidhi_statutory_input_hash_key`(`tenant_id`, `app_type`, `as_of_date`, `evidence_hash`),
    INDEX `nidhi_statutory_input_eff_idx`(`tenant_id`, `app_type`, `effective_from`, `effective_to`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TRIGGER nidhi_statutory_input_no_update_after_approval BEFORE UPDATE ON nidhi_statutory_inputs FOR EACH ROW
BEGIN
  IF OLD.approved_at IS NOT NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_STATUTORY_INPUT';
  END IF;
END;

CREATE TRIGGER nidhi_statutory_input_no_delete BEFORE DELETE ON nidhi_statutory_inputs FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_STATUTORY_INPUT';
