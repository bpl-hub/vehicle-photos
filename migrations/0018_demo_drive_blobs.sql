-- DEMO MODE ONLY (test site "webtest" / local demo): photo bytes of the emulated Drive when the
-- account has no R2. Stays empty in production (DRIVE_MODE=google never writes here).
CREATE TABLE IF NOT EXISTS demo_drive_blobs (
  id TEXT PRIMARY KEY,
  mime_type TEXT NOT NULL,
  data BLOB NOT NULL
);
