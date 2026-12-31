-- Conserver l'identité du compte ayant réellement publié chaque vidéo de boutique.
ALTER TABLE store_promotional_videos
  ADD COLUMN publisher_user_id TEXT REFERENCES users(id) ON DELETE SET NULL;

-- Pour les vidéos historiques, le propriétaire connu est la seule attribution vérifiable.
UPDATE store_promotional_videos
SET publisher_user_id = (
  SELECT e.owner_id
  FROM professional_establishments e
  WHERE e.id = store_promotional_videos.establishment_id
)
WHERE publisher_user_id IS NULL;
