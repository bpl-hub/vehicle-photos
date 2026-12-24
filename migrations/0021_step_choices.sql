-- Tick steps ("ติ๊กเลือก", e.g. แพลตฟอร์ม): what the operator ticked, saved with "Done".
-- JSON [{ "step": id, "label": "แพลตฟอร์ม", "values": ["Shopee"] }]. The names are copied into the set, so
-- renaming or deleting an option later never changes old sets. NULL = nothing ticked.
ALTER TABLE rounds ADD COLUMN choices TEXT;
