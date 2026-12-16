-- Run as database administrator. The app connects only through its Unix account.
CREATE DATABASE IF NOT EXISTS peta_testing CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS 'peta_testing_app'@'localhost' IDENTIFIED VIA unix_socket;

CREATE TABLE IF NOT EXISTS peta_testing.projects (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  seed_key VARCHAR(32) NULL UNIQUE,
  name VARCHAR(100) NOT NULL,
  description VARCHAR(400) NOT NULL DEFAULT '',
  version INT UNSIGNED NOT NULL DEFAULT 1,
  graph_version INT UNSIGNED NULL DEFAULT NULL,
  snapshot JSON NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

GRANT SELECT, INSERT, UPDATE ON peta_testing.projects TO 'peta_testing_app'@'localhost';
