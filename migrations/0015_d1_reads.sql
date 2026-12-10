-- Free plan: D1 allows 5M rows read per day. The 15-minute cleanup used to walk every finished
-- job (index on status, next_run_at) to find the expired ones: ~3,000 rows x 96 runs a day.
-- This index orders jobs by status, then by when they last changed, so the cleanup
-- reads just the rows it deletes.
CREATE INDEX idx_jobs_status_updated ON jobs(status, updated_at);

-- Local OCR computers: 0 = primary (gets new plates first), 1 = backup 1, 2 = backup 2.
-- A backup takes a plate the primary has not picked up within 20 s (40 s for backup 2),
-- or one the primary could not read. Everyone starts as primary (same as before).
ALTER TABLE ocr_agents ADD COLUMN role INTEGER NOT NULL DEFAULT 0;
