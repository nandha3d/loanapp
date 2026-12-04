ALTER TABLE `nidhi_ledger_outbox`
    ADD COLUMN `claim_token` VARCHAR(191) NULL,
    ADD COLUMN `claim_until` DATETIME(3) NULL;
