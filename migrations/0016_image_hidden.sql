-- "ซ่อนรูป": hide ONE photo of a set (e.g. a wrong photo) from the dashboard viewer, saves and exports.
-- Only the app's view changes; the file in Google Drive is never touched. Unhide puts it back.
ALTER TABLE images ADD COLUMN hidden_at INTEGER;
ALTER TABLE images ADD COLUMN hidden_by TEXT;
