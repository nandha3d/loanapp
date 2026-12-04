-- CreateTable
CREATE TABLE `nidhi_financial_events` (
    `id` VARCHAR(191) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(191) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(191) NOT NULL,
    `source_ref` VARCHAR(191) NOT NULL,
    `sequence` INTEGER NOT NULL,
    `subject_ref` VARCHAR(191) NOT NULL,
    `business_date` DATE NOT NULL,
    `request_hash` CHAR(64) NOT NULL,
    `matrix_hash` CHAR(64) NOT NULL,
    `policy_decision_id` VARCHAR(191) NOT NULL,
    `journal_entry_id` VARCHAR(191) NOT NULL,
    `reverses_event_id` VARCHAR(191) NULL,
    `cash_entry_id` VARCHAR(191) NULL,
    `bank_evidence_id` VARCHAR(191) NULL,
    `allocation` JSON NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `nidhi_financial_events_policy_decision_id_key`(`policy_decision_id`),
    UNIQUE INDEX `nidhi_financial_events_journal_entry_id_key`(`journal_entry_id`),
    UNIQUE INDEX `nidhi_financial_events_reverses_event_id_key`(`reverses_event_id`),
    UNIQUE INDEX `nidhi_financial_events_cash_entry_id_key`(`cash_entry_id`),
    UNIQUE INDEX `nidhi_financial_events_bank_evidence_id_key`(`bank_evidence_id`),
    INDEX `nidhi_event_branch_day_idx`(`tenant_id`, `app_type`, `branch_id`, `business_date`),
    UNIQUE INDEX `nidhi_event_source_key`(`tenant_id`, `app_type`, `kind`, `source_ref`, `sequence`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_ledger_outbox` (
    `event_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `delivered_at` DATETIME(3) NULL,

    INDEX `nidhi_ledger_outbox_delivered_at_created_at_idx`(`delivered_at`, `created_at`),
    PRIMARY KEY (`event_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_ledger_days` (
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(191) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `business_date` DATE NOT NULL,
    `held` BOOLEAN NOT NULL,
    `report` JSON NOT NULL,
    `checked_at` DATETIME(3) NOT NULL,

    INDEX `nidhi_ledger_day_hold_idx`(`tenant_id`, `app_type`, `held`, `business_date`),
    PRIMARY KEY (`tenant_id`, `app_type`, `branch_id`, `business_date`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `nidhi_financial_events` ADD CONSTRAINT `nidhi_financial_events_policy_decision_id_fkey` FOREIGN KEY (`policy_decision_id`) REFERENCES `nidhi_policy_decisions`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `nidhi_financial_events` ADD CONSTRAINT `nidhi_financial_events_journal_entry_id_fkey` FOREIGN KEY (`journal_entry_id`) REFERENCES `journal_entries`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `nidhi_financial_events` ADD CONSTRAINT `nidhi_financial_events_reverses_event_id_fkey` FOREIGN KEY (`reverses_event_id`) REFERENCES `nidhi_financial_events`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `nidhi_financial_events` ADD CONSTRAINT `nidhi_financial_events_cash_entry_id_fkey` FOREIGN KEY (`cash_entry_id`) REFERENCES `account_entries`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE `nidhi_financial_events` ADD CONSTRAINT `nidhi_financial_events_bank_evidence_id_fkey` FOREIGN KEY (`bank_evidence_id`) REFERENCES `bank_statement_lines`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `nidhi_ledger_outbox` ADD CONSTRAINT `nidhi_ledger_outbox_event_id_fkey` FOREIGN KEY (`event_id`) REFERENCES `nidhi_financial_events`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- Completed Nidhi events and their linked financial records are append-only.
CREATE TRIGGER nidhi_event_no_update BEFORE UPDATE ON nidhi_financial_events FOR EACH ROW
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_FINANCIAL_EVENT';
CREATE TRIGGER nidhi_event_no_delete BEFORE DELETE ON nidhi_financial_events FOR EACH ROW
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_FINANCIAL_EVENT';
CREATE TRIGGER nidhi_outbox_no_delete BEFORE DELETE ON nidhi_ledger_outbox FOR EACH ROW
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_OUTBOX';

CREATE TRIGGER nidhi_journal_no_update BEFORE UPDATE ON journal_entries FOR EACH ROW
BEGIN
  IF EXISTS (SELECT 1 FROM nidhi_financial_events WHERE journal_entry_id = OLD.id) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_JOURNAL';
  END IF;
END;

CREATE TRIGGER nidhi_line_no_update BEFORE UPDATE ON journal_lines FOR EACH ROW
BEGIN
  IF EXISTS (SELECT 1 FROM nidhi_financial_events WHERE journal_entry_id IN (OLD.entry_id, NEW.entry_id)) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_JOURNAL_LINE';
  END IF;
END;

CREATE TRIGGER nidhi_line_no_delete BEFORE DELETE ON journal_lines FOR EACH ROW
BEGIN
  IF EXISTS (SELECT 1 FROM nidhi_financial_events WHERE journal_entry_id = OLD.entry_id) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_JOURNAL_LINE';
  END IF;
END;

CREATE TRIGGER nidhi_line_no_insert_after_posting BEFORE INSERT ON journal_lines FOR EACH ROW
BEGIN
  IF EXISTS (SELECT 1 FROM nidhi_financial_events WHERE journal_entry_id = NEW.entry_id) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_JOURNAL_LINE';
  END IF;
END;

CREATE TRIGGER nidhi_cash_no_update BEFORE UPDATE ON account_entries FOR EACH ROW
BEGIN
  IF EXISTS (SELECT 1 FROM nidhi_financial_events WHERE cash_entry_id = OLD.id) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_CASH_ENTRY';
  END IF;
END;

CREATE TRIGGER nidhi_bank_evidence_no_update BEFORE UPDATE ON bank_statement_lines FOR EACH ROW
BEGIN
  IF EXISTS (SELECT 1 FROM nidhi_financial_events WHERE bank_evidence_id = OLD.id) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_BANK_EVIDENCE';
  END IF;
END;
