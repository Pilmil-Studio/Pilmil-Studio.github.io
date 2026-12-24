-- Passages de leçon : nombre d'avis par valeur, puis les remarques (sans le code relecteur).
SELECT phrase, SUM(avis = 'oui') AS oui, SUM(avis = 'autrement') AS autrement, SUM(avis = 'non') AS non, SUM(avis = 'passe') AS passe
FROM avis
WHERE phrase GLOB '*-l[0-9]-*'
GROUP BY phrase
ORDER BY phrase;

SELECT phrase, avis, parle, remarque, region, nom, modifie_le
FROM avis
WHERE phrase GLOB '*-l[0-9]-*' AND remarque IS NOT NULL
ORDER BY phrase, modifie_le;
