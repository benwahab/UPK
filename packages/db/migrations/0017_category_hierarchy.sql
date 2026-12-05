PRAGMA foreign_keys = ON;

-- Rubriques principales et sous-catégories UPK.
-- Les catégories historiques sont conservées : les lieux existants gardent leurs références.
INSERT OR IGNORE INTO categories (id, nom, slug, icone, ordre, parent_id, created_at) VALUES
('grp-sante','Santé','rubrique-sante','heart-pulse',1,NULL,CURRENT_TIMESTAMP),
('grp-transport','Transport et mobilité','rubrique-transport','bus',2,NULL,CURRENT_TIMESTAMP),
('grp-finance','Banque et finance','rubrique-finance','landmark',3,NULL,CURRENT_TIMESTAMP),
('grp-alimentation','Alimentation et restauration','rubrique-alimentation','utensils',4,NULL,CURRENT_TIMESTAMP),
('grp-commerce','Commerces et magasins','rubrique-commerce','store',5,NULL,CURRENT_TIMESTAMP),
('grp-artisans','Artisans et réparations','rubrique-artisans','wrench',6,NULL,CURRENT_TIMESTAMP),
('grp-services','Services du quotidien','rubrique-services','briefcase',7,NULL,CURRENT_TIMESTAMP),
('grp-education','Éducation','rubrique-education','graduation-cap',8,NULL,CURRENT_TIMESTAMP),
('grp-loisirs','Loisirs, sport et événements','rubrique-loisirs','trophy',9,NULL,CURRENT_TIMESTAMP),
('grp-public','Administration et organisations','rubrique-public','building-columns',10,NULL,CURRENT_TIMESTAMP),
('grp-hebergement','Hébergement','rubrique-hebergement','bed',11,NULL,CURRENT_TIMESTAMP),
('grp-cultes','Lieux de culte','rubrique-cultes','place-of-worship',12,NULL,CURRENT_TIMESTAMP);

INSERT OR IGNORE INTO category_translations (category_id, langue, nom)
SELECT id, 'fr', nom FROM categories WHERE id LIKE 'grp-%';

UPDATE categories SET parent_id='grp-sante' WHERE slug IN ('pharmacie','sante');
UPDATE categories SET parent_id='grp-transport' WHERE slug IN ('transport','station-service');
UPDATE categories SET parent_id='grp-finance' WHERE slug IN ('banque','distributeur');
UPDATE categories SET parent_id='grp-alimentation' WHERE slug IN ('restaurant','marche');
UPDATE categories SET parent_id='grp-commerce' WHERE slug IN ('commerce');
UPDATE categories SET parent_id='grp-artisans' WHERE slug IN ('garage','services-professionnels');
UPDATE categories SET parent_id='grp-education' WHERE slug IN ('ecole');
UPDATE categories SET parent_id='grp-loisirs' WHERE slug IN ('loisirs');
UPDATE categories SET parent_id='grp-public' WHERE slug IN ('administration');
UPDATE categories SET parent_id='grp-hebergement' WHERE slug IN ('hotel');
UPDATE categories SET parent_id='grp-cultes' WHERE slug IN ('lieu-culte');

INSERT OR IGNORE INTO categories (id, nom, slug, icone, ordre, parent_id, created_at) VALUES
('cat-centre-sante-integre','Centre de santé intégré (CSI)','centre-sante-integre','hospital',1,'grp-sante',CURRENT_TIMESTAMP),
('cat-hopital','Hôpital','hopital','hospital',2,'grp-sante',CURRENT_TIMESTAMP),
('cat-clinique','Clinique','clinique','hospital',3,'grp-sante',CURRENT_TIMESTAMP),
('cat-cabinet-medical','Cabinet médical','cabinet-medical','stethoscope',4,'grp-sante',CURRENT_TIMESTAMP),
('cat-laboratoire','Laboratoire d’analyses','laboratoire-analyses','flask-conical',5,'grp-sante',CURRENT_TIMESTAMP),
('cat-maternite','Maternité','maternite','baby',6,'grp-sante',CURRENT_TIMESTAMP),
('cat-opticien','Opticien','opticien','glasses',7,'grp-sante',CURRENT_TIMESTAMP),
('cat-gare-routiere','Gare routière','gare-routiere','bus',1,'grp-transport',CURRENT_TIMESTAMP),
('cat-arret-bus','Arrêt de bus','arret-bus','bus',2,'grp-transport',CURRENT_TIMESTAMP),
('cat-taxi','Station de taxi','station-taxi','car',3,'grp-transport',CURRENT_TIMESTAMP),
('cat-rond-point','Rond-point','rond-point','traffic-cone',4,'grp-transport',CURRENT_TIMESTAMP),
('cat-guichet','Guichet','guichet','wallet',1,'grp-finance',CURRENT_TIMESTAMP),
('cat-transfert-argent','Transfert d’argent','transfert-argent','send',2,'grp-finance',CURRENT_TIMESTAMP),
('cat-microfinance','Microfinance','microfinance','landmark',3,'grp-finance',CURRENT_TIMESTAMP),
('cat-fast-food','Fast-food','fast-food','sandwich',1,'grp-alimentation',CURRENT_TIMESTAMP),
('cat-patisserie','Pâtisserie','patisserie','cake',2,'grp-alimentation',CURRENT_TIMESTAMP),
('cat-glacerie','Glacerie','glacerie','ice-cream',3,'grp-alimentation',CURRENT_TIMESTAMP),
('cat-boulangerie','Boulangerie','boulangerie','croissant',4,'grp-alimentation',CURRENT_TIMESTAMP),
('cat-maquis','Maquis','maquis','utensils',5,'grp-alimentation',CURRENT_TIMESTAMP),
('cat-boutique','Boutique','boutique','store',1,'grp-commerce',CURRENT_TIMESTAMP),
('cat-supermarche','Supermarché','supermarche','shopping-cart',2,'grp-commerce',CURRENT_TIMESTAMP),
('cat-entrepot','Entrepôt / magasin de stockage','entrepot-magasin','warehouse',3,'grp-commerce',CURRENT_TIMESTAMP),
('cat-coiffure-homme','Salon de coiffure homme','coiffure-homme','scissors',1,'grp-services',CURRENT_TIMESTAMP),
('cat-coiffure-femme','Salon de coiffure femme','coiffure-femme','scissors',2,'grp-services',CURRENT_TIMESTAMP),
('cat-lavage-auto','Lavage auto','lavage-auto','car',3,'grp-services',CURRENT_TIMESTAMP),
('cat-lavage-tapis','Lavage de tapis','lavage-tapis','waves',4,'grp-services',CURRENT_TIMESTAMP),
('cat-domicile','Domicile / résidence','domicile','house',5,'grp-services',CURRENT_TIMESTAMP),
('cat-quartier','Quartier','quartier','map-pin',6,'grp-services',CURRENT_TIMESTAMP),
('cat-menuiserie-bois','Menuiserie bois','menuiserie-bois','hammer',1,'grp-artisans',CURRENT_TIMESTAMP),
('cat-menuiserie-alu','Menuiserie aluminium','menuiserie-aluminium','hammer',2,'grp-artisans',CURRENT_TIMESTAMP),
('cat-menuiserie-metal','Menuiserie métallique','menuiserie-metallique','hammer',3,'grp-artisans',CURRENT_TIMESTAMP),
('cat-soudure','Soudure','soudure','wrench',4,'grp-artisans',CURRENT_TIMESTAMP),
('cat-electricien','Électricien','electricien','zap',5,'grp-artisans',CURRENT_TIMESTAMP),
('cat-plombier','Plombier','plombier','wrench',6,'grp-artisans',CURRENT_TIMESTAMP),
('cat-reparation-telephone','Réparation téléphone','reparation-telephone','smartphone',7,'grp-artisans',CURRENT_TIMESTAMP),
('cat-garage-auto','Garage automobile','garage-automobile','car',8,'grp-artisans',CURRENT_TIMESTAMP),
('cat-garage-moto','Garage moto','garage-moto','bike',9,'grp-artisans',CURRENT_TIMESTAMP),
('cat-ecole','École','etablissement-scolaire','school',1,'grp-education',CURRENT_TIMESTAMP),
('cat-universite','Université / institut','universite-institut','graduation-cap',2,'grp-education',CURRENT_TIMESTAMP),
('cat-centre-formation','Centre de formation','centre-formation','book-open',3,'grp-education',CURRENT_TIMESTAMP),
('cat-sport','Installation sportive','sport','trophy',1,'grp-loisirs',CURRENT_TIMESTAMP),
('cat-evenement','Événement','evenement','calendar-days',2,'grp-loisirs',CURRENT_TIMESTAMP),
('cat-parc','Parc / espace de loisirs','parc-loisirs','trees',3,'grp-loisirs',CURRENT_TIMESTAMP),
('cat-ong','ONG / association','ong-association','handshake',1,'grp-public',CURRENT_TIMESTAMP),
('cat-service-public','Service public','service-public','building-columns',2,'grp-public',CURRENT_TIMESTAMP),
('cat-station-service','Station-service','station-service-detail','fuel',1,'grp-transport',CURRENT_TIMESTAMP),
('cat-hotel','Hôtel / auberge','hotel-auberge','bed',1,'grp-hebergement',CURRENT_TIMESTAMP);

INSERT OR IGNORE INTO category_translations (category_id, langue, nom)
SELECT id, 'fr', nom FROM categories WHERE id LIKE 'cat-%';

-- Traductions des nouvelles rubriques et sous-catégories.
INSERT OR IGNORE INTO category_translations (category_id, langue, nom)
SELECT id, 'en', CASE slug
  WHEN 'rubrique-sante' THEN 'Health'
  WHEN 'rubrique-transport' THEN 'Transport and mobility'
  WHEN 'rubrique-finance' THEN 'Banking and finance'
  WHEN 'rubrique-alimentation' THEN 'Food and dining'
  WHEN 'rubrique-commerce' THEN 'Shops and stores'
  WHEN 'rubrique-artisans' THEN 'Trades and repairs'
  WHEN 'rubrique-services' THEN 'Everyday services'
  WHEN 'rubrique-education' THEN 'Education'
  WHEN 'rubrique-loisirs' THEN 'Leisure, sports and events'
  WHEN 'rubrique-public' THEN 'Administration and organizations'
  WHEN 'rubrique-hebergement' THEN 'Accommodation'
  WHEN 'rubrique-cultes' THEN 'Places of worship'
  WHEN 'centre-sante-integre' THEN 'Integrated health centre (CSI)'
  WHEN 'hopital' THEN 'Hospital'
  WHEN 'clinique' THEN 'Clinic'
  WHEN 'cabinet-medical' THEN 'Medical practice'
  WHEN 'laboratoire-analyses' THEN 'Medical laboratory'
  WHEN 'maternite' THEN 'Maternity hospital'
  WHEN 'opticien' THEN 'Optician'
  WHEN 'gare-routiere' THEN 'Bus station'
  WHEN 'arret-bus' THEN 'Bus stop'
  WHEN 'station-taxi' THEN 'Taxi stand'
  WHEN 'rond-point' THEN 'Roundabout'
  WHEN 'guichet' THEN 'Service counter'
  WHEN 'transfert-argent' THEN 'Money transfer'
  WHEN 'microfinance' THEN 'Microfinance'
  WHEN 'fast-food' THEN 'Fast food'
  WHEN 'patisserie' THEN 'Pastry shop'
  WHEN 'glacerie' THEN 'Ice cream shop'
  WHEN 'boulangerie' THEN 'Bakery'
  WHEN 'maquis' THEN 'Maquis restaurant'
  WHEN 'boutique' THEN 'Shop'
  WHEN 'supermarche' THEN 'Supermarket'
  WHEN 'entrepot-magasin' THEN 'Warehouse / storage'
  WHEN 'coiffure-homme' THEN 'Men''s hair salon'
  WHEN 'coiffure-femme' THEN 'Women''s hair salon'
  WHEN 'lavage-auto' THEN 'Car wash'
  WHEN 'lavage-tapis' THEN 'Carpet cleaning'
  WHEN 'domicile' THEN 'Home / residence'
  WHEN 'quartier' THEN 'Neighbourhood'
  WHEN 'menuiserie-bois' THEN 'Woodworking'
  WHEN 'menuiserie-aluminium' THEN 'Aluminium joinery'
  WHEN 'menuiserie-metallique' THEN 'Metalworking'
  WHEN 'soudure' THEN 'Welding'
  WHEN 'electricien' THEN 'Electrician'
  WHEN 'plombier' THEN 'Plumber'
  WHEN 'reparation-telephone' THEN 'Phone repair'
  WHEN 'garage-automobile' THEN 'Car garage'
  WHEN 'garage-moto' THEN 'Motorcycle garage'
  WHEN 'etablissement-scolaire' THEN 'School'
  WHEN 'universite-institut' THEN 'University / institute'
  WHEN 'centre-formation' THEN 'Training centre'
  WHEN 'sport' THEN 'Sports facility'
  WHEN 'evenement' THEN 'Event'
  WHEN 'parc-loisirs' THEN 'Park / leisure area'
  WHEN 'ong-association' THEN 'NGO / association'
  WHEN 'service-public' THEN 'Public service'
  WHEN 'station-service-detail' THEN 'Fuel station'
  WHEN 'hotel-auberge' THEN 'Hotel / guesthouse'
  ELSE nom END
FROM categories WHERE slug IN ('rubrique-sante', 'rubrique-transport', 'rubrique-finance', 'rubrique-alimentation', 'rubrique-commerce', 'rubrique-artisans', 'rubrique-services', 'rubrique-education', 'rubrique-loisirs', 'rubrique-public', 'rubrique-hebergement', 'rubrique-cultes', 'centre-sante-integre', 'hopital', 'clinique', 'cabinet-medical', 'laboratoire-analyses', 'maternite', 'opticien', 'gare-routiere', 'arret-bus', 'station-taxi', 'rond-point', 'guichet', 'transfert-argent', 'microfinance', 'fast-food', 'patisserie', 'glacerie', 'boulangerie', 'maquis', 'boutique', 'supermarche', 'entrepot-magasin', 'coiffure-homme', 'coiffure-femme', 'lavage-auto', 'lavage-tapis', 'domicile', 'quartier', 'menuiserie-bois', 'menuiserie-aluminium', 'menuiserie-metallique', 'soudure', 'electricien', 'plombier', 'reparation-telephone', 'garage-automobile', 'garage-moto', 'etablissement-scolaire', 'universite-institut', 'centre-formation', 'sport', 'evenement', 'parc-loisirs', 'ong-association', 'service-public', 'station-service-detail', 'hotel-auberge');

INSERT OR IGNORE INTO category_translations (category_id, langue, nom)
SELECT id, 'ar', CASE slug
  WHEN 'rubrique-sante' THEN 'الصحة'
  WHEN 'rubrique-transport' THEN 'النقل والتنقل'
  WHEN 'rubrique-finance' THEN 'البنوك والتمويل'
  WHEN 'rubrique-alimentation' THEN 'الأطعمة والمطاعم'
  WHEN 'rubrique-commerce' THEN 'المتاجر والمحلات'
  WHEN 'rubrique-artisans' THEN 'الحرف والصيانة'
  WHEN 'rubrique-services' THEN 'الخدمات اليومية'
  WHEN 'rubrique-education' THEN 'التعليم'
  WHEN 'rubrique-loisirs' THEN 'الترفيه والرياضة والفعاليات'
  WHEN 'rubrique-public' THEN 'الإدارة والمنظمات'
  WHEN 'rubrique-hebergement' THEN 'الإقامة'
  WHEN 'rubrique-cultes' THEN 'أماكن العبادة'
  WHEN 'centre-sante-integre' THEN 'مركز صحي متكامل (CSI)'
  WHEN 'hopital' THEN 'مستشفى'
  WHEN 'clinique' THEN 'عيادة'
  WHEN 'cabinet-medical' THEN 'عيادة طبية'
  WHEN 'laboratoire-analyses' THEN 'مختبر تحاليل'
  WHEN 'maternite' THEN 'قسم الولادة'
  WHEN 'opticien' THEN 'أخصائي بصريات'
  WHEN 'gare-routiere' THEN 'محطة حافلات'
  WHEN 'arret-bus' THEN 'موقف حافلات'
  WHEN 'station-taxi' THEN 'موقف سيارات الأجرة'
  WHEN 'rond-point' THEN 'دوار'
  WHEN 'guichet' THEN 'شباك خدمات'
  WHEN 'transfert-argent' THEN 'تحويل الأموال'
  WHEN 'microfinance' THEN 'التمويل الأصغر'
  WHEN 'fast-food' THEN 'وجبات سريعة'
  WHEN 'patisserie' THEN 'محل حلويات'
  WHEN 'glacerie' THEN 'محل مثلجات'
  WHEN 'boulangerie' THEN 'مخبزة'
  WHEN 'maquis' THEN 'مطعم ماكيس'
  WHEN 'boutique' THEN 'متجر'
  WHEN 'supermarche' THEN 'سوبرماركت'
  WHEN 'entrepot-magasin' THEN 'مستودع / مخزن'
  WHEN 'coiffure-homme' THEN 'صالون حلاقة رجالي'
  WHEN 'coiffure-femme' THEN 'صالون تجميل نسائي'
  WHEN 'lavage-auto' THEN 'غسيل السيارات'
  WHEN 'lavage-tapis' THEN 'غسيل السجاد'
  WHEN 'domicile' THEN 'منزل / سكن'
  WHEN 'quartier' THEN 'حي'
  WHEN 'menuiserie-bois' THEN 'نجارة خشبية'
  WHEN 'menuiserie-aluminium' THEN 'نجارة الألمنيوم'
  WHEN 'menuiserie-metallique' THEN 'أشغال معدنية'
  WHEN 'soudure' THEN 'لحام'
  WHEN 'electricien' THEN 'كهربائي'
  WHEN 'plombier' THEN 'سباك'
  WHEN 'reparation-telephone' THEN 'إصلاح الهواتف'
  WHEN 'garage-automobile' THEN 'مرآب سيارات'
  WHEN 'garage-moto' THEN 'مرآب دراجات نارية'
  WHEN 'etablissement-scolaire' THEN 'مدرسة'
  WHEN 'universite-institut' THEN 'جامعة / معهد'
  WHEN 'centre-formation' THEN 'مركز تدريب'
  WHEN 'sport' THEN 'منشأة رياضية'
  WHEN 'evenement' THEN 'فعالية'
  WHEN 'parc-loisirs' THEN 'حديقة / منطقة ترفيه'
  WHEN 'ong-association' THEN 'منظمة غير حكومية / جمعية'
  WHEN 'service-public' THEN 'مرفق حكومي'
  WHEN 'station-service-detail' THEN 'محطة وقود'
  WHEN 'hotel-auberge' THEN 'فندق / نزل'
  ELSE nom END
FROM categories WHERE slug IN ('rubrique-sante', 'rubrique-transport', 'rubrique-finance', 'rubrique-alimentation', 'rubrique-commerce', 'rubrique-artisans', 'rubrique-services', 'rubrique-education', 'rubrique-loisirs', 'rubrique-public', 'rubrique-hebergement', 'rubrique-cultes', 'centre-sante-integre', 'hopital', 'clinique', 'cabinet-medical', 'laboratoire-analyses', 'maternite', 'opticien', 'gare-routiere', 'arret-bus', 'station-taxi', 'rond-point', 'guichet', 'transfert-argent', 'microfinance', 'fast-food', 'patisserie', 'glacerie', 'boulangerie', 'maquis', 'boutique', 'supermarche', 'entrepot-magasin', 'coiffure-homme', 'coiffure-femme', 'lavage-auto', 'lavage-tapis', 'domicile', 'quartier', 'menuiserie-bois', 'menuiserie-aluminium', 'menuiserie-metallique', 'soudure', 'electricien', 'plombier', 'reparation-telephone', 'garage-automobile', 'garage-moto', 'etablissement-scolaire', 'universite-institut', 'centre-formation', 'sport', 'evenement', 'parc-loisirs', 'ong-association', 'service-public', 'station-service-detail', 'hotel-auberge');

