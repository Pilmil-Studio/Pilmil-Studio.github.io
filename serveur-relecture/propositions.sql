-- Propositions et remarques, phrase par phrase (sans le code relecteur, passages de leçon exclus : voir lecon.sql).
SELECT phrase, avis, parle, proposition, remarque, region, nom, modifie_le
FROM avis
WHERE (proposition IS NOT NULL OR remarque IS NOT NULL) AND phrase NOT GLOB '*-l[0-9]-*'
ORDER BY phrase, modifie_le;
