-- =============================================================================
-- IQ POS Sales CRM — Initial Schema (001_init.sql)
-- Compatible with MariaDB 10.4+ and MySQL 8.0+
-- Charset: utf8mb4 / utf8mb4_unicode_ci | Engine: InnoDB
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Auth, RBAC & Audit Tables
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS roles (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(64) NOT NULL,
  name VARCHAR(100) NOT NULL,
  description VARCHAR(255) NULL,
  is_system TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_roles_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS modules (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `key` VARCHAR(64) NOT NULL,
  label VARCHAR(100) NOT NULL,
  route VARCHAR(120) NOT NULL,
  icon VARCHAR(64) NOT NULL,
  section VARCHAR(64) NOT NULL DEFAULT 'CRM',
  sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_modules_key (`key`),
  KEY idx_modules_sort (is_active, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS permissions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  module_key VARCHAR(64) NOT NULL,
  action VARCHAR(40) NOT NULL,
  code VARCHAR(100) NOT NULL,
  description VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_permissions_code (code),
  UNIQUE KEY uq_permissions_module_action (module_key, action),
  CONSTRAINT fk_permissions_module
    FOREIGN KEY (module_key) REFERENCES modules (`key`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS role_permissions (
  role_id BIGINT UNSIGNED NOT NULL,
  permission_id BIGINT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (role_id, permission_id),
  CONSTRAINT fk_role_permissions_role
    FOREIGN KEY (role_id) REFERENCES roles (id)
    ON DELETE CASCADE,
  CONSTRAINT fk_role_permissions_permission
    FOREIGN KEY (permission_id) REFERENCES permissions (id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(191) NOT NULL,
  phone VARCHAR(30) NULL,
  password_hash VARCHAR(255) NOT NULL,
  role_id BIGINT UNSIGNED NOT NULL,
  manager_id BIGINT UNSIGNED NULL,
  data_scope ENUM('all', 'team', 'own') NOT NULL DEFAULT 'own',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  token_version INT UNSIGNED NOT NULL DEFAULT 1,
  created_by BIGINT UNSIGNED NULL,
  last_login_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_email (email),
  KEY idx_users_role (role_id),
  KEY idx_users_manager (manager_id),
  KEY idx_users_active (is_active),
  CONSTRAINT fk_users_role
    FOREIGN KEY (role_id) REFERENCES roles (id)
    ON DELETE RESTRICT,
  CONSTRAINT fk_users_manager
    FOREIGN KEY (manager_id) REFERENCES users (id)
    ON DELETE SET NULL,
  CONSTRAINT fk_users_created_by
    FOREIGN KEY (created_by) REFERENCES users (id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_permissions (
  user_id BIGINT UNSIGNED NOT NULL,
  permission_id BIGINT UNSIGNED NOT NULL,
  is_allowed TINYINT(1) NOT NULL,
  updated_by BIGINT UNSIGNED NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, permission_id),
  KEY idx_user_permissions_perm (permission_id),
  CONSTRAINT fk_user_permissions_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE,
  CONSTRAINT fk_user_permissions_permission
    FOREIGN KEY (permission_id) REFERENCES permissions (id)
    ON DELETE CASCADE,
  CONSTRAINT fk_user_permissions_updated_by
    FOREIGN KEY (updated_by) REFERENCES users (id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  token_hash CHAR(64) NOT NULL,
  expires_at DATETIME NOT NULL,
  revoked_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_refresh_tokens_hash (token_hash),
  KEY idx_refresh_tokens_user (user_id, revoked_at),
  KEY idx_refresh_tokens_expires (expires_at),
  CONSTRAINT fk_refresh_tokens_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  actor_id BIGINT UNSIGNED NULL,
  entity_type VARCHAR(64) NOT NULL,
  entity_id BIGINT UNSIGNED NULL,
  action VARCHAR(64) NOT NULL,
  old_value JSON NULL,
  new_value JSON NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_audit_entity (entity_type, entity_id),
  KEY idx_audit_actor (actor_id),
  KEY idx_audit_created (created_at),
  CONSTRAINT fk_audit_logs_actor
    FOREIGN KEY (actor_id) REFERENCES users (id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 2. IQ POS CRM Domain Tables
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS leads (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  business_name VARCHAR(180) NOT NULL,
  store_type ENUM('retail', 'restaurant', 'pharmacy', 'supermarket', 'salon', 'other') NOT NULL DEFAULT 'retail',
  outlet_count INT UNSIGNED NOT NULL DEFAULT 1,
  contact_name VARCHAR(120) NOT NULL,
  phone VARCHAR(30) NOT NULL,
  email VARCHAR(191) NULL,
  city VARCHAR(100) NULL,
  state VARCHAR(100) NULL,
  source VARCHAR(64) NOT NULL DEFAULT 'website',
  status ENUM('new', 'contacted', 'qualified', 'proposal', 'won', 'lost') NOT NULL DEFAULT 'new',
  priority ENUM('low', 'medium', 'high') NOT NULL DEFAULT 'medium',
  estimated_value DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  notes TEXT NULL,
  assigned_to BIGINT UNSIGNED NULL,
  created_by BIGINT UNSIGNED NULL,
  converted_customer_id BIGINT UNSIGNED NULL,
  deleted_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_leads_status (status),
  KEY idx_leads_assigned (assigned_to),
  KEY idx_leads_created_by (created_by),
  KEY idx_leads_deleted (deleted_at),
  KEY idx_leads_phone (phone),
  CONSTRAINT fk_leads_assigned
    FOREIGN KEY (assigned_to) REFERENCES users (id)
    ON DELETE SET NULL,
  CONSTRAINT fk_leads_created_by
    FOREIGN KEY (created_by) REFERENCES users (id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS customers (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  lead_id BIGINT UNSIGNED NULL,
  business_name VARCHAR(180) NOT NULL,
  store_type ENUM('retail', 'restaurant', 'pharmacy', 'supermarket', 'salon', 'other') NOT NULL DEFAULT 'retail',
  outlet_count INT UNSIGNED NOT NULL DEFAULT 1,
  contact_name VARCHAR(120) NOT NULL,
  phone VARCHAR(30) NOT NULL,
  email VARCHAR(191) NULL,
  billing_address VARCHAR(255) NULL,
  city VARCHAR(100) NULL,
  state VARCHAR(100) NULL,
  tax_id VARCHAR(64) NULL,
  pos_plan VARCHAR(100) NULL,
  status ENUM('active', 'inactive', 'churned') NOT NULL DEFAULT 'active',
  account_owner_id BIGINT UNSIGNED NULL,
  created_by BIGINT UNSIGNED NULL,
  deleted_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_customers_lead (lead_id),
  KEY idx_customers_status (status),
  KEY idx_customers_owner (account_owner_id),
  KEY idx_customers_created_by (created_by),
  KEY idx_customers_deleted (deleted_at),
  CONSTRAINT fk_customers_lead
    FOREIGN KEY (lead_id) REFERENCES leads (id)
    ON DELETE SET NULL,
  CONSTRAINT fk_customers_owner
    FOREIGN KEY (account_owner_id) REFERENCES users (id)
    ON DELETE SET NULL,
  CONSTRAINT fk_customers_created_by
    FOREIGN KEY (created_by) REFERENCES users (id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE leads
  ADD CONSTRAINT fk_leads_converted_customer
    FOREIGN KEY (converted_customer_id) REFERENCES customers (id)
    ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS deals (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(180) NOT NULL,
  lead_id BIGINT UNSIGNED NULL,
  customer_id BIGINT UNSIGNED NULL,
  stage ENUM('discovery', 'demo_scheduled', 'proposal_sent', 'negotiation', 'closed_won', 'closed_lost') NOT NULL DEFAULT 'discovery',
  value DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  expected_close_date DATE NULL,
  position INT NOT NULL DEFAULT 0,
  assigned_to BIGINT UNSIGNED NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_deals_stage (stage),
  KEY idx_deals_assigned (assigned_to),
  KEY idx_deals_created_by (created_by),
  KEY idx_deals_lead (lead_id),
  KEY idx_deals_customer (customer_id),
  CONSTRAINT fk_deals_lead
    FOREIGN KEY (lead_id) REFERENCES leads (id)
    ON DELETE SET NULL,
  CONSTRAINT fk_deals_customer
    FOREIGN KEY (customer_id) REFERENCES customers (id)
    ON DELETE SET NULL,
  CONSTRAINT fk_deals_assigned
    FOREIGN KEY (assigned_to) REFERENCES users (id)
    ON DELETE SET NULL,
  CONSTRAINT fk_deals_created_by
    FOREIGN KEY (created_by) REFERENCES users (id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS follow_ups (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  lead_id BIGINT UNSIGNED NULL,
  customer_id BIGINT UNSIGNED NULL,
  type ENUM('call', 'whatsapp', 'email', 'visit') NOT NULL DEFAULT 'call',
  due_at DATETIME NOT NULL,
  status ENUM('pending', 'completed', 'missed') NOT NULL DEFAULT 'pending',
  notes TEXT NULL,
  reminder_sent TINYINT(1) NOT NULL DEFAULT 0,
  assigned_to BIGINT UNSIGNED NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_follow_ups_due (status, due_at, reminder_sent),
  KEY idx_follow_ups_assigned (assigned_to),
  KEY idx_follow_ups_created_by (created_by),
  KEY idx_follow_ups_lead (lead_id),
  KEY idx_follow_ups_customer (customer_id),
  CONSTRAINT fk_follow_ups_lead
    FOREIGN KEY (lead_id) REFERENCES leads (id)
    ON DELETE SET NULL,
  CONSTRAINT fk_follow_ups_customer
    FOREIGN KEY (customer_id) REFERENCES customers (id)
    ON DELETE SET NULL,
  CONSTRAINT fk_follow_ups_assigned
    FOREIGN KEY (assigned_to) REFERENCES users (id)
    ON DELETE SET NULL,
  CONSTRAINT fk_follow_ups_created_by
    FOREIGN KEY (created_by) REFERENCES users (id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS meetings (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(180) NOT NULL,
  lead_id BIGINT UNSIGNED NULL,
  customer_id BIGINT UNSIGNED NULL,
  scheduled_at DATETIME NOT NULL,
  duration_mins INT UNSIGNED NOT NULL DEFAULT 30,
  mode ENUM('online', 'in_person') NOT NULL DEFAULT 'online',
  location_or_link VARCHAR(255) NULL,
  status ENUM('scheduled', 'completed', 'cancelled') NOT NULL DEFAULT 'scheduled',
  notes TEXT NULL,
  host_id BIGINT UNSIGNED NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_meetings_scheduled (status, scheduled_at),
  KEY idx_meetings_host (host_id),
  KEY idx_meetings_created_by (created_by),
  KEY idx_meetings_lead (lead_id),
  KEY idx_meetings_customer (customer_id),
  CONSTRAINT fk_meetings_lead
    FOREIGN KEY (lead_id) REFERENCES leads (id)
    ON DELETE SET NULL,
  CONSTRAINT fk_meetings_customer
    FOREIGN KEY (customer_id) REFERENCES customers (id)
    ON DELETE SET NULL,
  CONSTRAINT fk_meetings_host
    FOREIGN KEY (host_id) REFERENCES users (id)
    ON DELETE SET NULL,
  CONSTRAINT fk_meetings_created_by
    FOREIGN KEY (created_by) REFERENCES users (id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS quotations (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  quote_number VARCHAR(40) NOT NULL,
  lead_id BIGINT UNSIGNED NULL,
  customer_id BIGINT UNSIGNED NULL,
  deal_id BIGINT UNSIGNED NULL,
  subtotal DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  discount_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  tax_rate DECIMAL(5,2) NOT NULL DEFAULT 18.00,
  tax_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  total_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  status ENUM('draft', 'sent', 'accepted', 'rejected', 'expired') NOT NULL DEFAULT 'draft',
  valid_until DATE NULL,
  terms TEXT NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_quotations_number (quote_number),
  KEY idx_quotations_status (status),
  KEY idx_quotations_created_by (created_by),
  KEY idx_quotations_lead (lead_id),
  KEY idx_quotations_customer (customer_id),
  KEY idx_quotations_deal (deal_id),
  CONSTRAINT fk_quotations_lead
    FOREIGN KEY (lead_id) REFERENCES leads (id)
    ON DELETE SET NULL,
  CONSTRAINT fk_quotations_customer
    FOREIGN KEY (customer_id) REFERENCES customers (id)
    ON DELETE SET NULL,
  CONSTRAINT fk_quotations_deal
    FOREIGN KEY (deal_id) REFERENCES deals (id)
    ON DELETE SET NULL,
  CONSTRAINT fk_quotations_created_by
    FOREIGN KEY (created_by) REFERENCES users (id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS quotation_items (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  quotation_id BIGINT UNSIGNED NOT NULL,
  item_name VARCHAR(180) NOT NULL,
  category ENUM('hardware', 'software', 'amc', 'setup', 'other') NOT NULL DEFAULT 'software',
  quantity DECIMAL(10,2) NOT NULL DEFAULT 1.00,
  unit_price DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  line_total DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  KEY idx_quotation_items_quotation (quotation_id),
  CONSTRAINT fk_quotation_items_quotation
    FOREIGN KEY (quotation_id) REFERENCES quotations (id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notifications (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  type VARCHAR(64) NOT NULL,
  title VARCHAR(160) NOT NULL,
  message VARCHAR(500) NOT NULL,
  entity_type VARCHAR(64) NULL,
  entity_id BIGINT UNSIGNED NULL,
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_notifications_user_read (user_id, is_read, created_at),
  CONSTRAINT fk_notifications_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
