-- Saved history filters ("การ์ดตัวกรอง"): a named set of capture profiles that everyone who can
-- open the history page can apply with one tap. Only the super admin creates/renames/removes them.
CREATE TABLE saved_filters (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  workflow_ids TEXT NOT NULL, -- JSON array of workflows.id
  sort INTEGER NOT NULL DEFAULT 0,
  created_by TEXT,
  created_at INTEGER NOT NULL,
  archived_at INTEGER
);
CREATE INDEX idx_saved_filters_sort ON saved_filters(archived_at, sort);
