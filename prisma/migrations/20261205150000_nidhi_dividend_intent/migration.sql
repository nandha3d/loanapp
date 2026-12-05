ALTER TABLE `nidhi_dividend_declarations`
  ADD COLUMN `terms_decision_id` VARCHAR(191) NULL,
  ADD COLUMN `evidence_hash` CHAR(64) NULL,
  ADD COLUMN `entitlements` JSON NULL,
  ADD UNIQUE INDEX `nidhi_dividend_terms_decision_key` (`terms_decision_id`);

CREATE TRIGGER nidhi_dividend_declaration_no_update BEFORE UPDATE ON nidhi_dividend_declarations FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_DIVIDEND_DECLARATION';

CREATE TRIGGER nidhi_dividend_declaration_no_delete BEFORE DELETE ON nidhi_dividend_declarations FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_DIVIDEND_DECLARATION';
