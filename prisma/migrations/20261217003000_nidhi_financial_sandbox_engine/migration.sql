-- Financial Sandbox, Simulation Engine & Production Execution Router

CREATE TABLE `nidhi_execution_intents` (
  `id` VARCHAR(128) NOT NULL,
  `tenant_id` VARCHAR(191) NOT NULL,
  `app_type` VARCHAR(32) NOT NULL,
  `branch_id` VARCHAR(191) NOT NULL,
  `idempotency_key` VARCHAR(128) NOT NULL,
  `execution_mode` VARCHAR(24) NOT NULL DEFAULT 'SANDBOX',
  `product_kind` VARCHAR(32) NOT NULL,
  `operation_type` VARCHAR(64) NOT NULL,
  `account_ref` VARCHAR(128) NOT NULL,
  `amount` DECIMAL(18, 2) NOT NULL,
  `currency` VARCHAR(12) NOT NULL DEFAULT 'INR',
  `provider_name` VARCHAR(64) NOT NULL,
  `provider_intent_ref` VARCHAR(128) NOT NULL,
  `settlement_ref` VARCHAR(128) NULL,
  `status` VARCHAR(32) NOT NULL DEFAULT 'INITIATED',
  `simulated_outcome` VARCHAR(48) NULL,
  `scenario_seed` VARCHAR(64) NULL,
  `maker_id` VARCHAR(191) NOT NULL,
  `checker_id` VARCHAR(191) NULL,
  `financial_event_id` VARCHAR(128) NULL,
  `journal_entry_id` VARCHAR(128) NULL,
  `bank_line_id` VARCHAR(128) NULL,
  `business_date` DATE NOT NULL,
  `metadata_json` JSON NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,

  UNIQUE INDEX `nidhi_execution_intents_provider_intent_ref_key`(`provider_intent_ref`),
  UNIQUE INDEX `nidhi_execution_intents_settlement_ref_key`(`settlement_ref`),
  UNIQUE INDEX `nidhi_exec_intent_idem_key`(`tenant_id`, `app_type`, `idempotency_key`),
  INDEX `nidhi_exec_intent_status_idx`(`tenant_id`, `app_type`, `branch_id`, `status`, `business_date`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `nidhi_payment_webhook_events` (
  `id` VARCHAR(128) NOT NULL,
  `tenant_id` VARCHAR(191) NOT NULL,
  `app_type` VARCHAR(32) NOT NULL,
  `branch_id` VARCHAR(191) NOT NULL,
  `execution_mode` VARCHAR(24) NOT NULL DEFAULT 'SANDBOX',
  `provider_event_id` VARCHAR(128) NOT NULL,
  `provider_intent_ref` VARCHAR(128) NOT NULL,
  `intent_id` VARCHAR(128) NULL,
  `event_status` VARCHAR(48) NOT NULL,
  `amount` DECIMAL(18, 2) NOT NULL,
  `currency` VARCHAR(12) NOT NULL DEFAULT 'INR',
  `signature_valid` BOOLEAN NOT NULL DEFAULT false,
  `payload_hash` CHAR(64) NOT NULL,
  `payload_json` JSON NOT NULL,
  `processing_status` VARCHAR(32) NOT NULL DEFAULT 'RECEIVED',
  `rejection_reason` VARCHAR(255) NULL,
  `received_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `processed_at` DATETIME(3) NULL,

  UNIQUE INDEX `nidhi_wh_event_key`(`tenant_id`, `app_type`, `provider_event_id`),
  INDEX `nidhi_wh_intent_idx`(`tenant_id`, `app_type`, `provider_intent_ref`, `processing_status`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `nidhi_sandbox_clock_states` (
  `id` VARCHAR(128) NOT NULL,
  `tenant_id` VARCHAR(191) NOT NULL,
  `app_type` VARCHAR(32) NOT NULL,
  `branch_id` VARCHAR(191) NOT NULL,
  `current_business_date` DATE NOT NULL,
  `last_advanced_by_id` VARCHAR(191) NULL,
  `last_reason` VARCHAR(255) NULL,
  `history_json` JSON NOT NULL,
  `updated_at` DATETIME(3) NOT NULL,

  UNIQUE INDEX `nidhi_sbx_clock_scope_key`(`tenant_id`, `app_type`, `branch_id`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `nidhi_scenario_runs` (
  `id` VARCHAR(128) NOT NULL,
  `tenant_id` VARCHAR(191) NOT NULL,
  `app_type` VARCHAR(32) NOT NULL,
  `branch_id` VARCHAR(191) NOT NULL,
  `scenario_code` VARCHAR(64) NOT NULL,
  `scenario_group` VARCHAR(48) NOT NULL,
  `execution_mode` VARCHAR(24) NOT NULL DEFAULT 'SANDBOX',
  `seed` VARCHAR(64) NOT NULL,
  `config_json` JSON NOT NULL,
  `status` VARCHAR(24) NOT NULL DEFAULT 'RUNNING',
  `summary_json` JSON NULL,
  `started_by_id` VARCHAR(191) NOT NULL,
  `started_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `completed_at` DATETIME(3) NULL,

  INDEX `nidhi_scenario_run_grp_idx`(`tenant_id`, `app_type`, `branch_id`, `scenario_group`, `started_at`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `nidhi_scenario_step_logs` (
  `id` VARCHAR(128) NOT NULL,
  `tenant_id` VARCHAR(191) NOT NULL,
  `app_type` VARCHAR(32) NOT NULL,
  `branch_id` VARCHAR(191) NOT NULL,
  `run_id` VARCHAR(128) NOT NULL,
  `step_index` INTEGER NOT NULL,
  `step_code` VARCHAR(64) NOT NULL,
  `input_json` JSON NOT NULL,
  `expected_outcome` VARCHAR(500) NOT NULL,
  `actual_outcome` VARCHAR(500) NOT NULL,
  `transaction_state` VARCHAR(48) NULL,
  `provider_ref` VARCHAR(128) NULL,
  `ledger_ref` VARCHAR(128) NULL,
  `approval_ref` VARCHAR(128) NULL,
  `error_code` VARCHAR(128) NULL,
  `status` VARCHAR(24) NOT NULL,
  `executed_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  INDEX `nidhi_scenario_step_run_idx`(`tenant_id`, `app_type`, `run_id`, `step_index`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

DROP TRIGGER IF EXISTS `nidhi_exec_intent_immutable_core`;
CREATE TRIGGER `nidhi_exec_intent_immutable_core` BEFORE UPDATE ON `nidhi_execution_intents` FOR EACH ROW
BEGIN
  IF NOT (
    OLD.`id` <=> NEW.`id` AND
    OLD.`tenant_id` <=> NEW.`tenant_id` AND
    OLD.`app_type` <=> NEW.`app_type` AND
    OLD.`execution_mode` <=> NEW.`execution_mode` AND
    OLD.`idempotency_key` <=> NEW.`idempotency_key` AND
    OLD.`amount` <=> NEW.`amount` AND
    OLD.`provider_intent_ref` <=> NEW.`provider_intent_ref`
  ) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_EXECUTION_INTENT_CORE';
  END IF;
END;

DROP TRIGGER IF EXISTS `nidhi_exec_intent_no_delete`;
CREATE TRIGGER `nidhi_exec_intent_no_delete` BEFORE DELETE ON `nidhi_execution_intents` FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_EXECUTION_INTENT';
END;

DROP TRIGGER IF EXISTS `nidhi_wh_event_no_delete`;
CREATE TRIGGER `nidhi_wh_event_no_delete` BEFORE DELETE ON `nidhi_payment_webhook_events` FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_WEBHOOK_EVENT';
END;

DROP TRIGGER IF EXISTS `nidhi_scenario_step_no_delete`;
CREATE TRIGGER `nidhi_scenario_step_no_delete` BEFORE DELETE ON `nidhi_scenario_step_logs` FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_SCENARIO_STEP';
END;
