-- Align category labels and the agreed Santé / Services financiers hierarchy.
UPDATE categories
SET nom = 'Services financiers'
WHERE slug = 'rubrique-finance';

UPDATE category_translations
SET nom = 'Services financiers'
WHERE category_id = (SELECT id FROM categories WHERE slug = 'rubrique-finance')
  AND langue = 'fr';

UPDATE category_translations
SET nom = 'Financial services'
WHERE category_id = (SELECT id FROM categories WHERE slug = 'rubrique-finance')
  AND langue = 'en';

UPDATE category_translations
SET nom = 'الخدمات المالية'
WHERE category_id = (SELECT id FROM categories WHERE slug = 'rubrique-finance')
  AND langue = 'ar';

UPDATE categories
SET nom = 'Laboratoire'
WHERE slug = 'laboratoire-analyses';

UPDATE category_translations
SET nom = 'Laboratoire'
WHERE category_id = (SELECT id FROM categories WHERE slug = 'laboratoire-analyses')
  AND langue = 'fr';

UPDATE category_translations
SET nom = 'Laboratory'
WHERE category_id = (SELECT id FROM categories WHERE slug = 'laboratoire-analyses')
  AND langue = 'en';

UPDATE categories SET ordre = 1 WHERE slug = 'pharmacie';
UPDATE categories SET ordre = 2 WHERE slug = 'clinique';
UPDATE categories SET ordre = 3 WHERE slug = 'cabinet-medical';
UPDATE categories SET ordre = 4 WHERE slug = 'laboratoire-analyses';
UPDATE categories SET ordre = 5 WHERE slug = 'centre-sante-integre';
UPDATE categories SET ordre = 6 WHERE slug = 'hopital';
UPDATE categories SET ordre = 7 WHERE slug = 'maternite';
UPDATE categories SET ordre = 8 WHERE slug = 'opticien';
