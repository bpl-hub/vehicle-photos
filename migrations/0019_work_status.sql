-- "สถานะงาน" (idea J): a follow-up status per photo set, for capture profiles that turn it on
-- (NODATA, OSBPL). NULL = not set yet ("ยังไม่ระบุ"). Values are codes; Thai labels live in
-- src/shared/workstatus.ts. Turning a profile's switch off hides the column but keeps the values.
ALTER TABLE rounds ADD COLUMN work_status TEXT;
ALTER TABLE rounds ADD COLUMN work_status_at INTEGER;
ALTER TABLE rounds ADD COLUMN work_status_by TEXT;
ALTER TABLE workflows ADD COLUMN work_status_enabled INTEGER NOT NULL DEFAULT 0;
-- Partial: only sets that have a status get an index entry (no extra write for every new set).
CREATE INDEX idx_rounds_work_status ON rounds(work_status, started_at) WHERE work_status IS NOT NULL;
