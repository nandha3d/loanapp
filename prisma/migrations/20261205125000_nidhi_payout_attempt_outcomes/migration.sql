CREATE TABLE `nidhi_payout_attempt_outcomes` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `attempt_id` VARCHAR(128) NOT NULL,
    `result` VARCHAR(32) NOT NULL,
    `evidence_hash` CHAR(64) NOT NULL,
    `observed_on` DATE NOT NULL,
    `decision_id` VARCHAR(191) NOT NULL,
    `maker_id` VARCHAR(191) NOT NULL,
    `checker_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    UNIQUE INDEX `nidhi_payout_outcome_decision_key` (`decision_id`),
    UNIQUE INDEX `nidhi_payout_outcome_result_key` (`attempt_id`, `result`),
    PRIMARY KEY (`id`),
    CONSTRAINT `nidhi_payout_outcome_attempt_fkey` FOREIGN KEY (`attempt_id`) REFERENCES `nidhi_payout_attempts` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TRIGGER nidhi_payout_outcome_no_update BEFORE UPDATE ON nidhi_payout_attempt_outcomes FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_PAYOUT_OUTCOME';

CREATE TRIGGER nidhi_payout_outcome_no_delete BEFORE DELETE ON nidhi_payout_attempt_outcomes FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_PAYOUT_OUTCOME';
