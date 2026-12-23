-- Ce qui peut être transmis à une institution : seulement avec accord, sans nom, ni code, ni île, ni date.
-- Relire les textes libres avant tout envoi : une personne peut s'y être nommée.
SELECT phrase, avis, parle, proposition, remarque
FROM avis
WHERE partage = 1 AND avis <> 'passe'
ORDER BY phrase, avis, proposition, remarque;
