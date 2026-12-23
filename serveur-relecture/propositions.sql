-- Propositions et remarques, phrase par phrase (sans le code relecteur).
SELECT phrase, avis, parle, proposition, remarque, region, nom, modifie_le
FROM avis
WHERE proposition IS NOT NULL OR remarque IS NOT NULL
ORDER BY phrase, modifie_le;
