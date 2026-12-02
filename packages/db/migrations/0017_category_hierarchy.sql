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
