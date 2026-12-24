-- Une ligne par phrase ayant au moins une réponse (passages de leçon exclus : voir lecon.sql).
-- total : avis hors « passe ». dont_quotidien : parmi eux, locuteurs « quotidien ».
-- La décision ne tient compte que des locuteurs « quotidien » ou « parfois » (avis_reference, hors « passe ») :
--   accord     : au moins 2 avis et « oui » strictement majoritaire ;
--   a_revoir   : au moins 2 avis et « autrement » + « non » strictement majoritaire ;
--   en_attente : moins de 2 avis, ou égalité (il faut un avis de plus).
WITH base AS (
  SELECT
    phrase,
    SUM(avis <> 'passe') AS total,
    SUM(avis = 'oui') AS oui,
    SUM(avis = 'autrement') AS autrement,
    SUM(avis = 'non') AS non,
    SUM(avis = 'passe') AS passe,
    SUM(avis <> 'passe' AND parle = 'quotidien') AS dont_quotidien,
    SUM(avis <> 'passe' AND parle IN ('quotidien', 'parfois')) AS avis_reference,
    SUM(avis = 'oui' AND parle IN ('quotidien', 'parfois')) AS oui_reference,
    SUM(avis IN ('autrement', 'non') AND parle IN ('quotidien', 'parfois')) AS reserve_reference
  FROM avis
  WHERE phrase NOT GLOB '*-l[0-9]-*'
  GROUP BY phrase
)
SELECT
  phrase, total, oui, autrement, non, passe, dont_quotidien, avis_reference,
  CASE
    WHEN avis_reference >= 2 AND oui_reference > reserve_reference THEN 'accord'
    WHEN avis_reference >= 2 AND reserve_reference > oui_reference THEN 'a_revoir'
    ELSE 'en_attente'
  END AS decision
FROM base
ORDER BY phrase;
