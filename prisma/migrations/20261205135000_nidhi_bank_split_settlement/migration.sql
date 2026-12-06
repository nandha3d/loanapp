ALTER TABLE `nidhi_payout_attempts`
    ADD COLUMN `split_settlement_event_id` VARCHAR(191) NULL,
    ADD INDEX `nidhi_payout_split_event_idx` (`split_settlement_event_id`),
    ADD CONSTRAINT `nidhi_payout_split_event_fkey` FOREIGN KEY (`split_settlement_event_id`)
        REFERENCES `nidhi_financial_events` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `nidhi_bank_split_mappings`
    ADD COLUMN `approval_decision_id` VARCHAR(191) NULL;
