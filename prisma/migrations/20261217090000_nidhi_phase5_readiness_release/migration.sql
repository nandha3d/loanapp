-- Phase 5 Operational Readiness, Blocker Queue, Release Manifest & Append-Only UAT Evidence

CREATE TABLE `nidhi_operational_blockers` (
  `id` VARCHAR(128) NOT NULL,
  `tenant_id` VARCHAR(191) NOT NULL,
  `app_type` VARCHAR(32) NOT NULL,
  `branch_id` VARCHAR(191) NOT NULL,
  `blocker_code` VARCHAR(64) NOT NULL,
  `category` VARCHAR(48) NOT NULL,
  `severity` VARCHAR(16) NOT NULL,
  `product_scope` VARCHAR(32) NOT NULL,
  `operation_scope` VARCHAR(32) NOT NULL,
  `subject_type` VARCHAR(48) NULL,
  `subject_id` VARCHAR(128) NULL,
  `status` VARCHAR(32) NOT NULL DEFAULT 'OPEN',
  `observed_value` VARCHAR(255) NOT NULL,
  `required_value` VARCHAR(255) NOT NULL,
  `owner_role` VARCHAR(48) NOT NULL,
  `owning_route` VARCHAR(191) NOT NULL,
  `reason_code` VARCHAR(128) NOT NULL,
  `correlation_id` VARCHAR(128) NULL,
  `detected_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `re_evaluated_at` DATETIME(3) NULL,
  `resolved_at` DATETIME(3) NULL,
  `updated_at` DATETIME(3) NOT NULL,

  UNIQUE INDEX `nidhi_op_blocker_scope_key`(`tenant_id`, `app_type`, `branch_id`, `blocker_code`, `operation_scope`),
  INDEX `nidhi_op_blocker_status_idx`(`tenant_id`, `app_type`, `branch_id`, `status`, `severity`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `nidhi_release_manifests` (
  `id` VARCHAR(128) NOT NULL,
  `tenant_id` VARCHAR(191) NOT NULL,
  `app_type` VARCHAR(32) NOT NULL,
  `branch_id` VARCHAR(191) NOT NULL,
  `manifest_code` VARCHAR(64) NOT NULL,
  `revision` INTEGER NOT NULL DEFAULT 1,
  `environment` VARCHAR(24) NOT NULL DEFAULT 'SANDBOX',
  `build_sha` VARCHAR(64) NOT NULL,
  `migration_version` VARCHAR(128) NOT NULL,
  `hosted_parity_status` VARCHAR(32) NOT NULL DEFAULT 'LOCAL_ONLY',
  `enabled_scope_json` JSON NOT NULL,
  `excluded_scope_json` JSON NOT NULL,
  `upstream_snapshots_json` JSON NOT NULL,
  `qa_summary_json` JSON NOT NULL,
  `reconciliation_summary_json` JSON NOT NULL,
  `digest` CHAR(64) NOT NULL,
  `status` VARCHAR(24) NOT NULL DEFAULT 'DRAFT',
  `production_authorized` BOOLEAN NOT NULL DEFAULT false,
  `submitted_by_id` VARCHAR(191) NULL,
  `submitted_at` DATETIME(3) NULL,
  `approved_by_id` VARCHAR(191) NULL,
  `approved_at` DATETIME(3) NULL,
  `revoked_by_id` VARCHAR(191) NULL,
  `revoked_at` DATETIME(3) NULL,
  `revoked_reason` VARCHAR(500) NULL,
  `expires_at` DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,

  UNIQUE INDEX `nidhi_release_manifest_rev_key`(`tenant_id`, `app_type`, `branch_id`, `manifest_code`, `revision`),
  INDEX `nidhi_release_manifest_status_idx`(`tenant_id`, `app_type`, `branch_id`, `status`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `nidhi_uat_evidence_records` (
  `id` VARCHAR(128) NOT NULL,
  `tenant_id` VARCHAR(191) NOT NULL,
  `app_type` VARCHAR(32) NOT NULL,
  `run_id` VARCHAR(128) NOT NULL,
  `criterion_id` VARCHAR(48) NOT NULL,
  `journey_code` VARCHAR(32) NOT NULL,
  `phase` VARCHAR(16) NOT NULL,
  `priority` VARCHAR(8) NOT NULL,
  `build_sha` VARCHAR(64) NOT NULL,
  `migration_version` VARCHAR(128) NOT NULL,
  `business_date` DATE NOT NULL,
  `fixture_version` VARCHAR(64) NOT NULL,
  `actor_roles` VARCHAR(191) NOT NULL,
  `method` VARCHAR(64) NOT NULL,
  `expected_assertion` VARCHAR(500) NOT NULL,
  `actual_result` VARCHAR(500) NOT NULL,
  `status` VARCHAR(32) NOT NULL,
  `artifact_path` VARCHAR(255) NOT NULL,
  `artifact_digest` CHAR(64) NOT NULL,
  `reviewer_id` VARCHAR(191) NULL,
  `reviewed_at` DATETIME(3) NULL,
  `defect_note` VARCHAR(500) NULL,
  `supersedes_id` VARCHAR(128) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  INDEX `nidhi_uat_evidence_crit_idx`(`tenant_id`, `app_type`, `criterion_id`, `created_at`),
  INDEX `nidhi_uat_evidence_run_idx`(`tenant_id`, `app_type`, `run_id`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

DROP TRIGGER IF EXISTS `nidhi_release_manifest_no_prod_toggle_ins`;
CREATE TRIGGER `nidhi_release_manifest_no_prod_toggle_ins` BEFORE INSERT ON `nidhi_release_manifests` FOR EACH ROW
BEGIN
  IF NEW.`production_authorized` <> 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'NIDHI_PROD_RELEASE_NOT_ALLOWED_IN_UI';
  END IF;
END;

DROP TRIGGER IF EXISTS `nidhi_release_manifest_no_prod_toggle_upd`;
CREATE TRIGGER `nidhi_release_manifest_no_prod_toggle_upd` BEFORE UPDATE ON `nidhi_release_manifests` FOR EACH ROW
BEGIN
  IF NEW.`production_authorized` <> 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'NIDHI_PROD_RELEASE_NOT_ALLOWED_IN_UI';
  END IF;
  IF OLD.`status` = 'APPROVED_SCOPED' AND NEW.`digest` <> OLD.`digest` THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_RELEASE_MANIFEST_DIGEST';
  END IF;
END;

DROP TRIGGER IF EXISTS `nidhi_uat_evidence_no_delete`;
CREATE TRIGGER `nidhi_uat_evidence_no_delete` BEFORE DELETE ON `nidhi_uat_evidence_records` FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_UAT_EVIDENCE_HISTORY';
END;
