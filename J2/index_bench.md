# Mesures des index

Les mesures ont été faites dans l'ordre du TP. Au début de la partie 2, seul l'index automatique `_id_` était présent.

## Q7  Index sur genres

| Mesure | Stage | totalDocsExamined | nReturned |
| --- | --- | ---: | ---: |
| Avant l'index | COLLSCAN | 23539 | 105 |
| Après l'index | FETCH + IXSCAN | 105 | 105 |

## Q8  Index composé ESR

| Mesure | Stage | totalDocsExamined | nReturned |
| --- | --- | ---: | ---: |
| Avant l'index composé | SORT + FETCH + IXSCAN | 13789 | 7761 |
| Après l'index composé | FETCH + IXSCAN | 7761 | 7761 |

## Q9  Index texte

| Mesure | Stage | totalDocsExamined | nReturned |
| --- | --- | ---: | ---: |
| Regex avant l'index texte | COLLSCAN | 23539 | 5 |
| Recherche après l'index texte | TEXT_MATCH + FETCH + IXSCAN | 12 | 12 |

La regex et la recherche texte ne donnent pas le même nombre de films, car l'index texte cherche dans `title` et dans `plot`.
