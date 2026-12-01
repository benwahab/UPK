PRAGMA foreign_keys = ON;

UPDATE place_aliases SET type = 'alias' WHERE type = 'brand' AND alias_normalise IN ('boa','اويليبيا','united bank for africa','world vision','بنك افريقيا','station total','اورنج','ايكوبنك','bank of africa','coris bank','oilibya','shell');
