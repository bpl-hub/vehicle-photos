-- Export rights and daily quotas. Rights/limits live in settings key 'export' (JSON, Super Admin only).
-- Per-member daily exports: NULL = the role's value, 0 = exports off for this member.
ALTER TABLE users ADD COLUMN export_quota INTEGER;
-- One row per Bangkok day per member: exports made and thumbnails reserved (CSV reserves none).
CREATE TABLE export_usage (
  day TEXT NOT NULL,
  user_id TEXT NOT NULL,
  exports INTEGER NOT NULL DEFAULT 0,
  thumbs INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, user_id)
);
-- Which file kind an export grant was for (only Excel/PDF grants may fetch thumbnails).
ALTER TABLE exports ADD COLUMN format TEXT NOT NULL DEFAULT 'excel';
