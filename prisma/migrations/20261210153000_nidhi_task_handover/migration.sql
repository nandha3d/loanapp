ALTER TABLE `approval_requests`
    ADD COLUMN `nidhi_assignee_id` VARCHAR(191) NULL,
    ADD INDEX `approval_requests_nidhi_assignee_idx` (`nidhi_assignee_id`),
    ADD CONSTRAINT `approval_requests_nidhi_assignee_id_fkey`
        FOREIGN KEY (`nidhi_assignee_id`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `accounting_approvals`
    ADD COLUMN `nidhi_assignee_id` VARCHAR(191) NULL,
    ADD INDEX `accounting_approvals_nidhi_assignee_idx` (`nidhi_assignee_id`),
    ADD CONSTRAINT `accounting_approvals_nidhi_assignee_id_fkey`
        FOREIGN KEY (`nidhi_assignee_id`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;
