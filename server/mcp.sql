CREATE TABLE IF NOT EXISTS peta_testing.mcp_drafts (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  project_id INT UNSIGNED NOT NULL,
  base_version INT UNSIGNED NOT NULL,
  fingerprint CHAR(64) CHARACTER SET ascii NOT NULL,
  proposal JSON NOT NULL,
  status ENUM('pending','applied','rejected') NOT NULL DEFAULT 'pending',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_at TIMESTAMP NULL,
  UNIQUE KEY uq_draft (project_id, fingerprint),
  CONSTRAINT fk_mcp_draft_project FOREIGN KEY (project_id) REFERENCES peta_testing.projects(id)
) ENGINE=InnoDB;
GRANT SELECT, INSERT, UPDATE ON peta_testing.mcp_drafts TO 'peta_testing_app'@'localhost';
