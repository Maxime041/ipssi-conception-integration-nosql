# Diagnostic MongoDB

## Q31. Explain avant et après index

Requête analysée.

```javascript
db.trips.find({ "start station id": 476 }).explain("executionStats")
```

| Mesure | Avant l'index | Après l'index |
| --- | ---: | ---: |
| Stage | COLLSCAN | FETCH puis IXSCAN |
| nReturned | 36 | 36 |
| totalKeysExamined | 0 | 36 |
| totalDocsExamined | 10 000 | 36 |
| totalDocsExamined / nReturned | 277,78 | 1 |

Index créé.

```javascript
db.trips.createIndex({ "start station id": 1 })
```

Après l'ajout de l'index, MongoDB examine exactement les 36 clés et les 36 documents qui correspondent à la requête.

## Q32. Profiler

Commandes exécutées.

```javascript
db.setProfilingLevel(1, { slowms: 0 })

db.trips.find({
  "end station name": "W 52 St & 9 Ave"
}).toArray()

db.trips.aggregate([
  { $group: { _id: "$usertype", n: { $sum: 1 } } }
]).toArray()

db.setProfilingLevel(0)
```

Le profiler contient 2 entrées.

| op | ns | millis | planSummary |
| --- | --- | ---: | --- |
| query | citibike.trips | 3 | COLLSCAN |
| command | citibike.trips | 9 | COLLSCAN |

`COLLSCAN` montre que les deux opérations ont parcouru la collection sans utiliser d'index adapté.

## Q33. Niveaux du profiler

Le niveau 0 désactive le profiler. Le niveau 1 enregistre seulement les opérations qui dépassent `slowms`. Le niveau 2 enregistre toutes les opérations.

En production, j'utiliserais le niveau 1 avec un seuil de 100 ms pour commencer. Le niveau 2 peut ralentir une base chargée et remplir très rapidement `system.profile`.

```javascript
db.system.profile.stats().capped
```

La commande renvoie `true`. La collection possède donc une taille limitée et les anciennes entrées sont remplacées par les nouvelles quand elle est pleine.

## Q34. Rechercher les COLLSCAN lents

```javascript
const N = 100

db.system.profile.find({
  planSummary: "COLLSCAN",
  millis: { $gt: N }
}, {
  _id: 0,
  ts: 1,
  op: 1,
  ns: 1,
  millis: 1,
  planSummary: 1,
  command: 1
}).sort({ ts: -1 })
```

La valeur de `N` peut être adaptée au seuil choisi pour la production.
