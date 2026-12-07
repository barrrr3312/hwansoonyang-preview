CREATE TABLE IF NOT EXISTS approved_pets (
  source_id TEXT PRIMARY KEY,
  row_json TEXT NOT NULL,
  approved_at TEXT NOT NULL,
  approved_by TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS catalogue_sessions (
  token_hash TEXT PRIMARY KEY,
  editor_id INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
