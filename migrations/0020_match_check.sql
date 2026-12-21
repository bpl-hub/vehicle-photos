-- "การตรวจสอบ": can the set be matched (จับคู่ได้ / จับคู่ไม่ได้), for capture profiles that turn it
-- on (NODATA). NULL = not set yet ("ยังไม่ระบุ"). Values are codes; Thai labels live in
-- src/shared/matchcheck.ts. Turning a profile's switch off hides the column but keeps the values.
ALTER TABLE rounds ADD COLUMN match_check TEXT;
ALTER TABLE rounds ADD COLUMN match_check_at INTEGER;
ALTER TABLE rounds ADD COLUMN match_check_by TEXT;
ALTER TABLE workflows ADD COLUMN match_check_enabled INTEGER NOT NULL DEFAULT 0;
-- Partial: only sets that have a value get an index entry (no extra write for every new set).
CREATE INDEX idx_rounds_match_check ON rounds(match_check, started_at) WHERE match_check IS NOT NULL;
