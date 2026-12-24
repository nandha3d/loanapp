CREATE TABLE auto_follow_ups (
  id VARCHAR(191) NOT NULL PRIMARY KEY,
  tenant_id VARCHAR(100) NOT NULL,
  branch_id VARCHAR(100) NOT NULL,
  app_type VARCHAR(100) NOT NULL,
  kind VARCHAR(32) NOT NULL,
  subject_id VARCHAR(100) NOT NULL,
  owner_id VARCHAR(100) NOT NULL,
  due_date DATE NOT NULL,
  done BOOLEAN NOT NULL DEFAULT false,
  revision INTEGER NOT NULL DEFAULT 1,
  updated_at DATETIME(3) NOT NULL,
  UNIQUE INDEX auto_follow_up_subject (tenant_id, branch_id, app_type, kind, subject_id),
  INDEX auto_follow_up_owner (tenant_id, branch_id, owner_id, due_date)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
