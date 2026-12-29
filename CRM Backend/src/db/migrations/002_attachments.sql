-- =============================================================================
-- IQ POS Sales CRM — Quotation Attachments (002_attachments.sql)
-- Compatible with MariaDB 10.4+ and MySQL 8.0+
-- =============================================================================

CREATE TABLE IF NOT EXISTS quotation_attachments (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  quotation_id BIGINT UNSIGNED NOT NULL,
  stored_name VARCHAR(120) NOT NULL,
  original_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  size_bytes INT UNSIGNED NOT NULL,
  uploaded_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_quotation_attachments_stored (stored_name),
  KEY idx_quotation_attachments_quote (quotation_id),
  CONSTRAINT fk_quotation_attachments_quote
    FOREIGN KEY (quotation_id) REFERENCES quotations (id)
    ON DELETE CASCADE,
  CONSTRAINT fk_quotation_attachments_user
    FOREIGN KEY (uploaded_by) REFERENCES users (id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
