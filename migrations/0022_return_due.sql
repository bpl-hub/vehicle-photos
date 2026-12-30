-- "กำหนดคืน": count down from the day a set started (+20 days) for capture profiles that turn it
-- on (NODATA). The due date is computed, only "ลงจุดแล้ว" (who and when) is stored.
ALTER TABLE rounds ADD COLUMN return_drop_at INTEGER;
ALTER TABLE rounds ADD COLUMN return_drop_by TEXT;
ALTER TABLE workflows ADD COLUMN return_due_enabled INTEGER NOT NULL DEFAULT 0;
-- Partial: only sets still counting, so the daily Telegram summary never reads finished ones.
CREATE INDEX idx_rounds_return_pending ON rounds(workflow_id, started_at)
  WHERE return_drop_at IS NULL AND removed_at IS NULL
    AND (work_status IS NULL OR work_status = 'pmd_review')
    AND (match_check IS NULL OR match_check <> 'matched');
