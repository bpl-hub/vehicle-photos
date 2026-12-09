-- Parcel number ("เลขพัสดุ", e.g. TH65019DYA1W7C) read from ONE parcel-label photo; one per set.
-- Three sources are compared: barcode + QR code (decoded on the phone) and the printed text (OCR).
-- parcel_reads = JSON {barcode, qr, ocr}; parcel_check = ok | single | conflict | missing | pending
-- ('single' / 'conflict' / 'missing' are shown to a person for review).
-- parcel_no_rev (reversed) lets "ends with" searches use an index too, like bar_code.
ALTER TABLE rounds ADD COLUMN parcel_no TEXT;
ALTER TABLE rounds ADD COLUMN parcel_no_rev TEXT;
ALTER TABLE rounds ADD COLUMN parcel_no_source TEXT NOT NULL DEFAULT 'none';
ALTER TABLE rounds ADD COLUMN parcel_reads TEXT;
ALTER TABLE rounds ADD COLUMN parcel_check TEXT;
CREATE INDEX idx_rounds_parcel_no ON rounds(parcel_no);
CREATE INDEX idx_rounds_parcel_no_rev ON rounds(parcel_no_rev);
CREATE INDEX idx_rounds_parcel_check ON rounds(parcel_check);
