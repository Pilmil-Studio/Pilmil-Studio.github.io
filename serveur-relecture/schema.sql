-- Avis des relecteurs. Une ligne par relecteur et par phrase ; cree_le ne change jamais (il date la purge du nom et de la région).
CREATE TABLE IF NOT EXISTS avis (
  relecteur   TEXT NOT NULL CHECK (length(relecteur) = 36),
  phrase      TEXT NOT NULL CHECK (length(phrase) BETWEEN 1 AND 80),
  avis        TEXT NOT NULL CHECK (avis IN ('oui', 'autrement', 'non', 'passe')),
  proposition TEXT CHECK (proposition IS NULL OR length(proposition) <= 300),
  remarque    TEXT CHECK (remarque IS NULL OR length(remarque) <= 500),
  parle       TEXT NOT NULL CHECK (parle IN ('quotidien', 'parfois', 'comprends', 'apprends')),
  partage     INTEGER NOT NULL DEFAULT 0 CHECK (partage IN (0, 1)),
  region      TEXT CHECK (region IS NULL OR length(region) <= 60),
  nom         TEXT CHECK (nom IS NULL OR length(nom) <= 60),
  cree_le     TEXT NOT NULL,
  modifie_le  TEXT NOT NULL,
  PRIMARY KEY (relecteur, phrase)
);
CREATE INDEX IF NOT EXISTS avis_cree_le ON avis (cree_le);
