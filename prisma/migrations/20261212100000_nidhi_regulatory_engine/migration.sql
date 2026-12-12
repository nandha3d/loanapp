-- CreateTable
CREATE TABLE `nidhi_regulatory_source_artifacts` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `source_code` VARCHAR(64) NOT NULL,
    `revision` INTEGER NOT NULL DEFAULT 1,
    `title` VARCHAR(255) NOT NULL,
    `issuer` VARCHAR(191) NOT NULL,
    `notification_number` VARCHAR(128) NOT NULL,
    `language` VARCHAR(16) NOT NULL DEFAULT 'en',
    `source_class` VARCHAR(48) NOT NULL,
    `notification_date` DATE NULL,
    `publication_date` DATE NULL,
    `commencement_date` DATE NULL,
    `original_url` VARCHAR(512) NOT NULL,
    `final_url` VARCHAR(512) NULL,
    `http_status` INTEGER NULL,
    `retrieved_at` DATETIME(3) NULL,
    `content_type` VARCHAR(128) NULL,
    `byte_length` INTEGER NULL,
    `checksum_sha256` CHAR(64) NULL,
    `page_count` INTEGER NULL,
    `verified_pages_json` JSON NULL,
    `archive_content_enc` LONGTEXT NULL,
    `verification_state` VARCHAR(48) NOT NULL DEFAULT 'PENDING_ARCHIVE',
    `review_state` VARCHAR(48) NOT NULL DEFAULT 'PENDING_REVIEW',
    `curator_id` VARCHAR(191) NOT NULL,
    `reviewer_id` VARCHAR(191) NULL,
    `reviewer_role` VARCHAR(48) NULL,
    `reviewed_at` DATETIME(3) NULL,
    `review_notes` VARCHAR(500) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `nidhi_reg_src_state_idx`(`tenant_id`, `app_type`, `verification_state`, `review_state`),
    UNIQUE INDEX `nidhi_reg_src_code_rev_key`(`tenant_id`, `app_type`, `source_code`, `revision`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_statutory_clause_revisions` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `clause_code` VARCHAR(64) NOT NULL,
    `revision` INTEGER NOT NULL DEFAULT 1,
    `legacy_group` VARCHAR(16) NOT NULL,
    `control_class` VARCHAR(32) NOT NULL,
    `execution_mode` VARCHAR(32) NOT NULL,
    `citation` VARCHAR(191) NOT NULL,
    `title` VARCHAR(255) NOT NULL,
    `paraphrase` VARCHAR(500) NOT NULL,
    `source_artifact_id` VARCHAR(128) NULL,
    `source_page` VARCHAR(64) NULL,
    `supersedes_id` VARCHAR(128) NULL,
    `effective_from` DATE NOT NULL,
    `effective_to` DATE NULL,
    `applicable_cohorts_json` JSON NOT NULL,
    `commands_json` JSON NOT NULL,
    `handler_key` VARCHAR(64) NOT NULL,
    `handler_version` VARCHAR(32) NOT NULL,
    `parameters_json` JSON NOT NULL,
    `parameter_digest` CHAR(64) NOT NULL,
    `evidence_contract_json` JSON NOT NULL,
    `review_status` VARCHAR(48) NOT NULL DEFAULT 'DRAFT_REVIEW_REQUIRED',
    `curator_id` VARCHAR(191) NOT NULL,
    `reviewer_id` VARCHAR(191) NULL,
    `reviewed_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `nidhi_clause_group_idx`(`tenant_id`, `app_type`, `legacy_group`, `review_status`),
    UNIQUE INDEX `nidhi_clause_rev_key`(`tenant_id`, `app_type`, `clause_code`, `revision`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_regulatory_bundles` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `bundle_code` VARCHAR(64) NOT NULL,
    `title` VARCHAR(255) NOT NULL,
    `legal_regime` VARCHAR(128) NOT NULL,
    `effective_from` DATE NOT NULL,
    `effective_to` DATE NULL,
    `clause_revision_ids_json` JSON NOT NULL,
    `bundle_digest` CHAR(64) NOT NULL,
    `handler_manifest_json` JSON NOT NULL,
    `review_status` VARCHAR(48) NOT NULL DEFAULT 'DRAFT',
    `curator_id` VARCHAR(191) NOT NULL,
    `reviewer_id` VARCHAR(191) NULL,
    `publisher_id` VARCHAR(191) NULL,
    `reviewed_at` DATETIME(3) NULL,
    `published_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `nidhi_reg_bundle_eff_idx`(`tenant_id`, `app_type`, `review_status`, `effective_from`),
    UNIQUE INDEX `nidhi_reg_bundle_code_key`(`tenant_id`, `app_type`, `bundle_code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_company_applicability_profiles` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `revision` INTEGER NOT NULL DEFAULT 1,
    `legal_name` VARCHAR(255) NOT NULL,
    `incorporation_date` DATE NOT NULL,
    `cohort` VARCHAR(48) NOT NULL,
    `declaration_status` VARCHAR(48) NOT NULL DEFAULT 'PENDING_DECLARATION',
    `gazette_reference` VARCHAR(191) NULL,
    `gazette_date` DATE NULL,
    `ndh4_filing_ref` VARCHAR(128) NULL,
    `ndh4_filed_at` DATE NULL,
    `commencement_filing_ref` VARCHAR(128) NULL,
    `commencement_verified` BOOLEAN NOT NULL DEFAULT false,
    `fit_and_proper_verified` BOOLEAN NOT NULL DEFAULT false,
    `operating_status` VARCHAR(48) NOT NULL DEFAULT 'RESTRICTED_SERVICING_ONLY',
    `registered_state` VARCHAR(96) NOT NULL,
    `registered_district` VARCHAR(96) NOT NULL,
    `three_consecutive_profit_years` BOOLEAN NOT NULL DEFAULT false,
    `audited_deposit_total` DECIMAL(18, 2) NULL,
    `audited_statement_date` DATE NULL,
    `audited_paid_up_capital` DECIMAL(18, 2) NULL,
    `audited_free_reserves` DECIMAL(18, 2) NULL,
    `accumulated_losses` DECIMAL(18, 2) NULL,
    `intangible_assets` DECIMAL(18, 2) NULL,
    `prior_year_dividend_pct` DECIMAL(6, 2) NULL,
    `external_deposit_rate_cap_pct` DECIMAL(6, 2) NULL,
    `external_rate_source_ref` VARCHAR(191) NULL,
    `highest_offered_deposit_rate_pct` DECIMAL(6, 2) NULL,
    `savings_benchmark_rate_pct` DECIMAL(6, 2) NULL,
    `field_collection_permitted` BOOLEAN NOT NULL DEFAULT false,
    `is_synthetic_training` BOOLEAN NOT NULL DEFAULT true,
    `evidence_artifact_ids_json` JSON NULL,
    `historical_names_json` JSON NULL,
    `governance_records_json` JSON NULL,
    `effective_from` DATE NOT NULL,
    `effective_to` DATE NULL,
    `maker_id` VARCHAR(191) NOT NULL,
    `checker_id` VARCHAR(191) NULL,
    `approved_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `nidhi_app_profile_eff_idx`(`tenant_id`, `app_type`, `approved_at`, `effective_from`),
    UNIQUE INDEX `nidhi_app_profile_rev_key`(`tenant_id`, `app_type`, `revision`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_compliance_evaluation_snapshots` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `workflow_request_id` VARCHAR(128) NULL,
    `policy_decision_id` VARCHAR(128) NULL,
    `financial_event_id` VARCHAR(128) NULL,
    `command` VARCHAR(64) NOT NULL,
    `stage` VARCHAR(32) NOT NULL,
    `subject_ref` VARCHAR(128) NOT NULL,
    `payload_hash` CHAR(64) NOT NULL,
    `policy_version_id` VARCHAR(128) NULL,
    `bundle_id` VARCHAR(128) NULL,
    `applicability_profile_id` VARCHAR(128) NULL,
    `product_version_id` VARCHAR(128) NULL,
    `business_date` DATE NOT NULL,
    `value_date` DATE NOT NULL,
    `evaluated_at` DATETIME(3) NOT NULL,
    `overall_disposition` VARCHAR(32) NOT NULL,
    `is_historical_legacy` BOOLEAN NOT NULL DEFAULT false,
    `facts_digest` CHAR(64) NOT NULL,
    `facts_json` JSON NOT NULL,
    `clause_results_json` JSON NOT NULL,
    `maker_id` VARCHAR(191) NULL,
    `checker_id` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `nidhi_eval_snap_subj_idx`(`tenant_id`, `app_type`, `branch_id`, `subject_ref`),
    INDEX `nidhi_eval_snap_dec_idx`(`policy_decision_id`),
    INDEX `nidhi_eval_snap_wf_idx`(`workflow_request_id`),
    INDEX `nidhi_eval_snap_evt_idx`(`financial_event_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_provenance_annotations` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `target_table` VARCHAR(64) NOT NULL,
    `target_record_id` VARCHAR(128) NOT NULL,
    `original_field` VARCHAR(64) NOT NULL,
    `original_value_hash` CHAR(64) NOT NULL,
    `original_reference` VARCHAR(512) NOT NULL,
    `defect_category` VARCHAR(64) NOT NULL,
    `corrected_source_artifact_id` VARCHAR(128) NULL,
    `corrected_reference` VARCHAR(512) NULL,
    `corrected_label` VARCHAR(191) NULL,
    `annotation_revision` INTEGER NOT NULL DEFAULT 1,
    `prior_annotation_id` VARCHAR(128) NULL,
    `reason` VARCHAR(500) NOT NULL,
    `approval_ref` VARCHAR(128) NULL,
    `backup_ref` VARCHAR(128) NULL,
    `author_id` VARCHAR(191) NOT NULL,
    `is_synthetic_fixture` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `nidhi_prov_ann_target_idx`(`tenant_id`, `app_type`, `target_table`, `target_record_id`),
    UNIQUE INDEX `nidhi_prov_ann_rev_key`(`tenant_id`, `app_type`, `target_table`, `target_record_id`, `original_field`, `annotation_revision`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Preserve append-only compliance snapshots and provenance annotations even if writes bypass Prisma.
CREATE TRIGGER nidhi_eval_snapshot_no_update BEFORE UPDATE ON nidhi_compliance_evaluation_snapshots FOR EACH ROW
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_EVALUATION_SNAPSHOT';
CREATE TRIGGER nidhi_eval_snapshot_no_delete BEFORE DELETE ON nidhi_compliance_evaluation_snapshots FOR EACH ROW
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_EVALUATION_SNAPSHOT';
CREATE TRIGGER nidhi_provenance_annotation_no_update BEFORE UPDATE ON nidhi_provenance_annotations FOR EACH ROW
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_PROVENANCE_ANNOTATION';
CREATE TRIGGER nidhi_provenance_annotation_no_delete BEFORE DELETE ON nidhi_provenance_annotations FOR EACH ROW
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_PROVENANCE_ANNOTATION';
