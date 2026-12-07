-- Services et spécialités recherchables (ex. « cardiologie » dans une clinique).
-- name_normalized est renseigné à l'écriture ; les anciennes lignes retombent
-- sur lower(name) à la lecture.
ALTER TABLE establishment_services ADD COLUMN name_normalized TEXT;
