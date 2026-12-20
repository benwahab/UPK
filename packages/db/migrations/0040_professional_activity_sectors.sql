ALTER TABLE account_applications
  ADD COLUMN activity_sectors_json TEXT NOT NULL DEFAULT '[]';
