-- Apply after server/projects.sql and the graph_version rollout.
CREATE TABLE IF NOT EXISTS peta_testing.ai_search_cache (
  project_id INT UNSIGNED NOT NULL,
  graph_version INT UNSIGNED NOT NULL,
  cache_key CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  payload JSON NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (project_id, cache_key),
  KEY idx_ai_graph (project_id, graph_version),
  KEY idx_ai_created (created_at),
  CONSTRAINT fk_ai_cache_project FOREIGN KEY (project_id) REFERENCES peta_testing.projects(id) ON DELETE CASCADE
) ENGINE=InnoDB;
GRANT SELECT, INSERT, UPDATE, DELETE ON peta_testing.ai_search_cache TO 'peta_testing_app'@'localhost';
