-- Warnings before the free plan runs out / OCR stops (D1 reads+writes, Google Drive storage,
-- all Local OCR computers offline). One row per alert kind (at most a handful of rows);
-- written only when a level changes, a reminder is sent or someone presses "รับทราบ".
CREATE TABLE alert_state (
  key TEXT PRIMARY KEY,
  level INTEGER NOT NULL DEFAULT 0,
  value TEXT,
  notified_at INTEGER,
  acked_at INTEGER,
  updated_at INTEGER NOT NULL
);
