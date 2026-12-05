-- A resume can be pinned to the top of the list. Pinning is not an edit: it leaves updated_at alone.
ALTER TABLE resumes ADD COLUMN pinned_at TEXT;
