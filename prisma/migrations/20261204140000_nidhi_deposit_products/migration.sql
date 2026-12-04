-- CreateTable
CREATE TABLE `nidhi_deposit_limits` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `policy_version_id` VARCHAR(191) NOT NULL,
    `minimum_fd_months` INTEGER NOT NULL,
    `minimum_rd_months` INTEGER NOT NULL,
    `maximum_months` INTEGER NOT NULL,
    `maximum_rate` DECIMAL(9, 6) NOT NULL,
    `maximum_deposit_liability` DECIMAL(18, 2) NOT NULL,
    `evidence_hash` CHAR(64) NOT NULL,
    `maker_id` VARCHAR(191) NOT NULL,
    `checker_id` VARCHAR(191) NULL,
    `approved_at` DATETIME(3) NULL,

    UNIQUE INDEX `nidhi_deposit_limits_policy_key`(`tenant_id`, `app_type`, `policy_version_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_deposit_products` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `code` VARCHAR(128) NOT NULL,
    `kind` VARCHAR(2) NOT NULL,

    UNIQUE INDEX `nidhi_deposit_product_code_key`(`tenant_id`, `app_type`, `branch_id`, `code`),
    UNIQUE INDEX `nidhi_deposit_product_scope_key`(`tenant_id`, `app_type`, `branch_id`, `id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `nidhi_deposit_product_versions` (
    `id` VARCHAR(128) NOT NULL,
    `tenant_id` VARCHAR(191) NOT NULL,
    `app_type` VARCHAR(32) NOT NULL,
    `branch_id` VARCHAR(191) NOT NULL,
    `product_id` VARCHAR(128) NOT NULL,
    `limits_id` VARCHAR(128) NOT NULL,
    `version_code` VARCHAR(128) NOT NULL,
    `effective_from` DATE NOT NULL,
    `effective_to` DATE NOT NULL,
    `terms` JSON NOT NULL,
    `evidence_hash` CHAR(64) NOT NULL,
    `maker_id` VARCHAR(191) NOT NULL,
    `checker_id` VARCHAR(191) NULL,
    `approved_at` DATETIME(3) NULL,

    INDEX `nidhi_deposit_effective_idx`(`tenant_id`, `app_type`, `branch_id`, `product_id`, `effective_from`, `effective_to`),
    UNIQUE INDEX `nidhi_deposit_version_code_key`(`tenant_id`, `app_type`, `branch_id`, `product_id`, `version_code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `nidhi_deposit_product_versions` ADD CONSTRAINT `nidhi_deposit_product_versions_tenant_id_app_type_branch_id_fkey` FOREIGN KEY (`tenant_id`, `app_type`, `branch_id`, `product_id`) REFERENCES `nidhi_deposit_products`(`tenant_id`, `app_type`, `branch_id`, `id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `nidhi_deposit_product_versions` ADD CONSTRAINT `nidhi_deposit_product_versions_limits_id_fkey` FOREIGN KEY (`limits_id`) REFERENCES `nidhi_deposit_limits`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;


CREATE TRIGGER nidhi_deposit_limits_no_update BEFORE UPDATE ON nidhi_deposit_limits FOR EACH ROW
BEGIN
  IF OLD.approved_at IS NOT NULL OR NOT (
    OLD.id <=> NEW.id AND OLD.tenant_id <=> NEW.tenant_id AND OLD.app_type <=> NEW.app_type AND
    OLD.branch_id <=> NEW.branch_id AND OLD.policy_version_id <=> NEW.policy_version_id AND
    OLD.minimum_fd_months <=> NEW.minimum_fd_months AND OLD.minimum_rd_months <=> NEW.minimum_rd_months AND
    OLD.maximum_months <=> NEW.maximum_months AND OLD.maximum_rate <=> NEW.maximum_rate AND
    OLD.maximum_deposit_liability <=> NEW.maximum_deposit_liability AND
    OLD.evidence_hash <=> NEW.evidence_hash AND OLD.maker_id <=> NEW.maker_id
  ) OR NEW.approved_at IS NULL OR NEW.checker_id IS NULL OR NEW.checker_id = OLD.maker_id THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_DEPOSIT_LIMITS';
  END IF;
END;

CREATE TRIGGER nidhi_deposit_limits_no_delete BEFORE DELETE ON nidhi_deposit_limits FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_DEPOSIT_LIMITS';

CREATE TRIGGER nidhi_deposit_version_no_update BEFORE UPDATE ON nidhi_deposit_product_versions FOR EACH ROW
BEGIN
  IF OLD.approved_at IS NOT NULL OR NOT (
    OLD.id <=> NEW.id AND OLD.tenant_id <=> NEW.tenant_id AND OLD.app_type <=> NEW.app_type AND
    OLD.branch_id <=> NEW.branch_id AND OLD.product_id <=> NEW.product_id AND OLD.limits_id <=> NEW.limits_id AND
    OLD.version_code <=> NEW.version_code AND OLD.effective_from <=> NEW.effective_from AND OLD.effective_to <=> NEW.effective_to AND
    OLD.terms <=> NEW.terms AND OLD.evidence_hash <=> NEW.evidence_hash AND OLD.maker_id <=> NEW.maker_id
  ) OR NEW.approved_at IS NULL OR NEW.checker_id IS NULL OR NEW.checker_id = OLD.maker_id THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_DEPOSIT_VERSION';
  END IF;
END;

CREATE TRIGGER nidhi_deposit_version_no_delete BEFORE DELETE ON nidhi_deposit_product_versions FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_DEPOSIT_VERSION';

CREATE TRIGGER nidhi_deposit_product_no_update BEFORE UPDATE ON nidhi_deposit_products FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_DEPOSIT_PRODUCT';

CREATE TRIGGER nidhi_deposit_product_no_delete BEFORE DELETE ON nidhi_deposit_products FOR EACH ROW
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'IMMUTABLE_NIDHI_DEPOSIT_PRODUCT';
