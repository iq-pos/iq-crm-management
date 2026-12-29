-- =============================================================================
-- Multi-Project Sales & Bug Tracking CRM — Migration 003 (003_projects_and_bugs.sql)
-- Compatible with MariaDB 10.4+ and MySQL 8.0+
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Projects & Project-Scoped RBAC Tables
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS projects (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(24) NOT NULL,
  name VARCHAR(140) NOT NULL,
  slug VARCHAR(140) NOT NULL,
  description TEXT NULL,
  category ENUM('pos', 'erp', 'ecommerce', 'mobile_app', 'saas', 'custom', 'other') NOT NULL DEFAULT 'pos',
  status ENUM('active', 'maintenance', 'archived') NOT NULL DEFAULT 'active',
  version VARCHAR(40) NULL,
  base_price DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  color VARCHAR(20) NOT NULL DEFAULT '#4F46E5',
  created_by BIGINT UNSIGNED NULL,
  deleted_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_projects_code (code),
  UNIQUE KEY uq_projects_slug (slug),
  KEY idx_projects_status (status, deleted_at),
  CONSTRAINT fk_projects_created_by
    FOREIGN KEY (created_by) REFERENCES users (id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS project_users (
  project_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  project_role_id BIGINT UNSIGNED NOT NULL,
  project_data_scope ENUM('all', 'team', 'own') NOT NULL DEFAULT 'own',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  assigned_by BIGINT UNSIGNED NULL,
  assigned_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (project_id, user_id),
  KEY idx_project_users_user (user_id, is_active),
  KEY idx_project_users_role (project_role_id),
  CONSTRAINT fk_project_users_project
    FOREIGN KEY (project_id) REFERENCES projects (id)
    ON DELETE CASCADE,
  CONSTRAINT fk_project_users_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE,
  CONSTRAINT fk_project_users_role
    FOREIGN KEY (project_role_id) REFERENCES roles (id)
    ON DELETE RESTRICT,
  CONSTRAINT fk_project_users_assigned_by
    FOREIGN KEY (assigned_by) REFERENCES users (id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS project_user_permissions (
  project_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  permission_id BIGINT UNSIGNED NOT NULL,
  is_allowed TINYINT(1) NOT NULL,
  updated_by BIGINT UNSIGNED NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (project_id, user_id, permission_id),
  KEY idx_pup_user (user_id, project_id),
  CONSTRAINT fk_pup_project
    FOREIGN KEY (project_id) REFERENCES projects (id)
    ON DELETE CASCADE,
  CONSTRAINT fk_pup_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE,
  CONSTRAINT fk_pup_permission
    FOREIGN KEY (permission_id) REFERENCES permissions (id)
    ON DELETE CASCADE,
  CONSTRAINT fk_pup_updated_by
    FOREIGN KEY (updated_by) REFERENCES users (id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 2. Link Existing CRM Domain Tables to `projects`
-- -----------------------------------------------------------------------------

ALTER TABLE leads
  ADD COLUMN project_id BIGINT UNSIGNED NULL AFTER id,
  ADD KEY idx_leads_project (project_id),
  ADD CONSTRAINT fk_leads_project
    FOREIGN KEY (project_id) REFERENCES projects (id)
    ON DELETE RESTRICT;

ALTER TABLE customers
  ADD COLUMN project_id BIGINT UNSIGNED NULL AFTER id,
  ADD KEY idx_customers_project (project_id),
  ADD CONSTRAINT fk_customers_project
    FOREIGN KEY (project_id) REFERENCES projects (id)
    ON DELETE RESTRICT;

ALTER TABLE deals
  ADD COLUMN project_id BIGINT UNSIGNED NULL AFTER id,
  ADD KEY idx_deals_project (project_id),
  ADD CONSTRAINT fk_deals_project
    FOREIGN KEY (project_id) REFERENCES projects (id)
    ON DELETE RESTRICT;

ALTER TABLE follow_ups
  ADD COLUMN project_id BIGINT UNSIGNED NULL AFTER id,
  ADD KEY idx_follow_ups_project (project_id),
  ADD CONSTRAINT fk_follow_ups_project
    FOREIGN KEY (project_id) REFERENCES projects (id)
    ON DELETE RESTRICT;

ALTER TABLE meetings
  ADD COLUMN project_id BIGINT UNSIGNED NULL AFTER id,
  ADD KEY idx_meetings_project (project_id),
  ADD CONSTRAINT fk_meetings_project
    FOREIGN KEY (project_id) REFERENCES projects (id)
    ON DELETE RESTRICT;

ALTER TABLE quotations
  ADD COLUMN project_id BIGINT UNSIGNED NULL AFTER id,
  ADD KEY idx_quotations_project (project_id),
  ADD CONSTRAINT fk_quotations_project
    FOREIGN KEY (project_id) REFERENCES projects (id)
    ON DELETE RESTRICT;

-- -----------------------------------------------------------------------------
-- 3. Bugs / Issue Tracking Tables
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS bugs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  bug_code VARCHAR(40) NOT NULL,
  project_id BIGINT UNSIGNED NOT NULL,
  customer_id BIGINT UNSIGNED NULL,
  lead_id BIGINT UNSIGNED NULL,
  title VARCHAR(200) NOT NULL,
  description TEXT NULL,
  steps_to_reproduce TEXT NULL,
  expected_behavior TEXT NULL,
  actual_behavior TEXT NULL,
  environment ENUM('production', 'staging', 'dev', 'client_site') NOT NULL DEFAULT 'production',
  module_area VARCHAR(100) NULL,
  severity ENUM('critical', 'high', 'medium', 'low') NOT NULL DEFAULT 'medium',
  priority ENUM('p1', 'p2', 'p3', 'p4') NOT NULL DEFAULT 'p2',
  status ENUM('open', 'in_progress', 'in_review', 'resolved', 'closed', 'reopened') NOT NULL DEFAULT 'open',
  reported_by BIGINT UNSIGNED NULL,
  assigned_to BIGINT UNSIGNED NULL,
  resolved_at DATETIME NULL,
  closed_at DATETIME NULL,
  deleted_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_bugs_code (bug_code),
  KEY idx_bugs_project_status (project_id, status),
  KEY idx_bugs_project_severity (project_id, severity),
  KEY idx_bugs_assigned (assigned_to),
  KEY idx_bugs_reported (reported_by),
  KEY idx_bugs_deleted (deleted_at),
  CONSTRAINT fk_bugs_project
    FOREIGN KEY (project_id) REFERENCES projects (id)
    ON DELETE RESTRICT,
  CONSTRAINT fk_bugs_customer
    FOREIGN KEY (customer_id) REFERENCES customers (id)
    ON DELETE SET NULL,
  CONSTRAINT fk_bugs_lead
    FOREIGN KEY (lead_id) REFERENCES leads (id)
    ON DELETE SET NULL,
  CONSTRAINT fk_bugs_reported_by
    FOREIGN KEY (reported_by) REFERENCES users (id)
    ON DELETE SET NULL,
  CONSTRAINT fk_bugs_assigned_to
    FOREIGN KEY (assigned_to) REFERENCES users (id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bug_comments (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  bug_id BIGINT UNSIGNED NOT NULL,
  author_id BIGINT UNSIGNED NULL,
  comment TEXT NOT NULL,
  is_internal TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_bug_comments_bug (bug_id, created_at),
  CONSTRAINT fk_bug_comments_bug
    FOREIGN KEY (bug_id) REFERENCES bugs (id)
    ON DELETE CASCADE,
  CONSTRAINT fk_bug_comments_author
    FOREIGN KEY (author_id) REFERENCES users (id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bug_attachments (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  bug_id BIGINT UNSIGNED NOT NULL,
  stored_name VARCHAR(120) NOT NULL,
  original_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  size_bytes INT UNSIGNED NOT NULL,
  uploaded_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_bug_attachments_stored (stored_name),
  KEY idx_bug_attachments_bug (bug_id),
  CONSTRAINT fk_bug_attachments_bug
    FOREIGN KEY (bug_id) REFERENCES bugs (id)
    ON DELETE CASCADE,
  CONSTRAINT fk_bug_attachments_user
    FOREIGN KEY (uploaded_by) REFERENCES users (id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
