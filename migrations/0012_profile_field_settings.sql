-- Field-app settings per capture profile ("ตั้งค่าแอปภาคสนาม" tabs).
-- JSON {settings:{...}, texts:{lang:{key:text}}}; NULL = follow the global ("ทั่วไป") values.
ALTER TABLE workflows ADD COLUMN field_settings TEXT;
