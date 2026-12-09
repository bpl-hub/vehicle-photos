-- Parcel number ("เลขพัสดุ", e.g. TH47014ZZ3K93C) read from a parcel-label photo; one per set.
-- parcel_no_rev (reversed) lets "ends with" searches use an index too, like bar_code.
ALTER TABLE rounds ADD COLUMN parcel_no TEXT;
ALTER TABLE rounds ADD COLUMN parcel_no_rev TEXT;
ALTER TABLE rounds ADD COLUMN parcel_no_source TEXT NOT NULL DEFAULT 'none';
CREATE INDEX idx_rounds_parcel_no ON rounds(parcel_no);
CREATE INDEX idx_rounds_parcel_no_rev ON rounds(parcel_no_rev);
