# TP Jour 4

## Partie A

### A0. Monter le cluster

Depuis le dossier `J4`, les commandes PowerShell sont les suivantes.

```powershell
docker compose -f docker-compose.shard.yml up -d

Start-Sleep -Seconds 15

docker exec cfg1 mongosh --quiet --eval 'rs.initiate({_id:"cfgRS",configsvr:true,members:[{_id:0,host:"cfg1:27017"}]})'
docker exec shardA mongosh --quiet --eval 'rs.initiate({_id:"shardA",members:[{_id:0,host:"shardA:27017"}]})'
docker exec shardB mongosh --quiet --eval 'rs.initiate({_id:"shardB",members:[{_id:0,host:"shardB:27017"}]})'

Start-Sleep -Seconds 15

docker exec mongos mongosh --quiet --eval 'sh.addShard("shardA/shardA:27017"); sh.addShard("shardB/shardB:27017")'
docker exec mongos mongosh --quiet config --eval 'db.settings.updateOne({_id:"chunksize"},{$set:{value:1}},{upsert:true})'
docker exec mongos mongosh --quiet --eval 'sh.status()'
```

### Q1

`cfg1` est le Config Server. Il stocke les métadonnées du cluster, notamment la carte qui indique sur quel shard se trouve chaque intervalle.

`shardA` et `shardB` stockent les documents. Chaque shard est ici un Replica Set composé d'un seul nœud pour simplifier le TP.

`mongos` est le routeur. L'application lui envoie les requêtes et il les redirige vers le bon shard. Il ne stocke aucune donnée utilisateur.

La taille de 1 Mo permet de créer plusieurs chunks avec seulement 29 470 documents. En production, cette valeur créerait trop de petits chunks et trop de migrations. Cela utiliserait inutilement le réseau, le disque et le processeur.

### Q2

```javascript
db.zips.getShardDistribution()
```

Le cluster possède 2 chunks. `shardA` affiche 9 242 documents, soit 23,87 %. `shardB` affiche 29 470 documents, soit 76,12 %. La répartition affichée n'est pas équilibrée.

### Q3

Les frontières obtenues sont les suivantes.

```text
shardA [MinKey -> KY]
shardB [KY -> MaxKey]
```

`MinKey` représente la plus petite valeur possible et `MaxKey` la plus grande. La coupure se trouve sur `KY`.

`KY` n'est pas le milieu de l'alphabet. Le balancer a distribué les chunks disponibles. Il n'a pas cherché à mettre exactement le même nombre de documents sur chaque shard.

### Q4

```javascript
["FL", "MI", "NY", "TX"].forEach(s =>
  sh.splitAt("census.zips", { state: s })
)
```

Après une minute, le nombre de chunks passe de 2 à 6. `shardA` en possède 2 et `shardB` en possède 4.

Les pourcentages restent à 23,87 % pour `shardA` et 76,12 % pour `shardB`. Ils ont donc bougé de 0 point.

Les États les plus présents sont `TX` avec 1 676 documents, `NY` avec 1 596, `CA` avec 1 523, `PA` avec 1 458 et `IL` avec 1 240. Ajouter des coupures ne déplace pas automatiquement les données. Avec une clé de faible cardinalité, le balancer ne peut pas séparer les documents qui possèdent la même valeur de `state`.

### Q5

```javascript
db.zips.countDocuments({})
db.zips.estimatedDocumentCount()
```

`countDocuments` renvoie 29 470. `estimatedDocumentCount` renvoie 38 712. L'écart est de 9 242 documents.

Cet écart correspond exactement aux 9 242 documents affichés sur `shardA` dans la Q2. Ce sont des documents orphelins laissés temporairement après la migration d'un chunk.

Il faut éviter `estimatedDocumentCount` sur une collection shardée, car il additionne des métadonnées qui peuvent encore compter les orphelins. `countDocuments` est plus fiable, mais plus coûteux car MongoDB doit réellement exécuter un comptage sur les données.

La valeur de `orphanCleanupDelaySecs` obtenue sur le cluster est 900 secondes, soit 15 minutes. La prédiction était que `countDocuments` resterait à 29 470 et que `estimatedDocumentCount` reviendrait à 29 470 après le nettoyage.

La vérification a confirmé cette prédiction. Après le nettoyage automatique, les deux commandes ont renvoyé 29 470.

Une anomalie temporaire est dangereuse car elle peut disparaître avant le diagnostic. Elle devient alors difficile à reproduire alors qu'elle a déjà pu produire un mauvais chiffre dans l'application.

### Q6

```javascript
db.zips.find({ state: "NY" }).explain("executionStats")
```

Le stage racine est `SINGLE_SHARD`. Seul `shardB` est interrogé. La requête renvoie 1 596 documents et en examine 1 596.

```javascript
db.zips.find({ city: "NEW YORK" }).explain("executionStats")
```

Le stage racine est `SHARD_MERGE`. `shardA` et `shardB` sont interrogés. La requête renvoie 40 documents et en examine 38 712.

### Q7

La requête sur `state` est ciblée car `state` est la shard key. Le stage `SINGLE_SHARD` et la liste contenant seulement `shardB` le confirment.

La requête sur `city` est broadcast. Le stage `SHARD_MERGE` et la liste contenant `shardA` et `shardB` montrent que les deux shards sont contactés.

Le rapport de la requête broadcast est `38 712 / 40`, soit `967,8` documents examinés pour un document renvoyé.

Avec 20 shards et 500 millions de documents, la requête mobiliserait les 20 machines et pourrait lire les 500 millions de documents. Ajouter des shards n'améliore donc pas ce type de requête si la shard key ne correspond pas aux recherches de l'application.

### Q8

```javascript
sh.shardCollection("census.zips_hashed", { _id: "hashed" })
```

`shardA` contient 14 517 documents, soit 49,26 %. `shardB` en contient 14 953, soit 50,73 %. La collection possède 4 chunks, avec 2 chunks par shard.

MongoDB prépare plusieurs plages de valeurs hachées avant l'import. Les documents sont ensuite envoyés directement vers ces plages. Le hachage répartit donc presque uniformément les valeurs de `_id`.

`countDocuments` et `estimatedDocumentCount` renvoient tous les deux 29 470. Il n'y a pas d'écart, car les documents ont été placés directement sur leur shard et aucun chunk contenant des données n'a dû être migré.

### Q9

```javascript
db.zips_hashed.find({ state: "NY" }).explain("executionStats")
```

Le stage racine est `SHARD_MERGE`, alors qu'il était `SINGLE_SHARD` avec la clé `state`. Une clé hachée répartit mieux les données, mais elle rend broadcast une requête qui ne filtre pas sur cette clé.

| Shard key | Cardinalité | Distribution mesurée | Requête sur state ciblée | Verdict |
| --- | ---: | --- | --- | --- |
| `{ state: 1 }` | 51 | 23,87 % et 76,12 % | Oui | Requêtes ciblées, mais distribution mauvaise |
| `{ _id: "hashed" }` | 29 470 | 49,26 % et 50,73 % | Non | Bonne distribution, mais requêtes métier broadcast |
| `{ zip: 1 }` | 29 467 | Non mesurée dans ce TP | Non | Bonne cardinalité, mais ne cible pas la recherche par État |
| `{ state: 1, zip: 1 }` | 29 470 couples | Non mesurée dans ce TP | Oui | Meilleur compromis si les requêtes utilisent surtout state |

Pour cette application, la clé composée `{ state: 1, zip: 1 }` est le meilleur choix proposé. `state` garde les recherches par État ciblées et `zip` augmente la cardinalité pour mieux découper les États importants.

## Partie B

### Q10

Les noms de champs qui contiennent des espaces doivent être écrits entre guillemets.

```javascript
db.trips.find({ "start station id": 476 })
```

Dans un pipeline, la référence au champ doit aussi rester dans une chaîne.

```javascript
{ $group: { _id: "$start station id", n: { $sum: 1 } } }
```

Sans les guillemets, JavaScript ne peut pas lire le nom du champ. Le message obtenu est `SyntaxError: Unexpected token, expected ","`.

### Q11

```javascript
db.trips.aggregate([
  {
    $group: {
      _id: null,
      debut: { $min: "$start time" },
      fin: { $max: "$stop time" }
    }
  }
])
```

Le premier départ est le 1er janvier 2016 à 00:00:41 UTC. La dernière arrivée est le 5 janvier 2016 à 21:47:46 UTC.

Les départs ont lieu les 1er et 2 janvier. La date du 5 janvier vient d'un trajet anormalement long qui se termine plusieurs jours après son départ.

### Q12

```javascript
db.trips.aggregate([
  { $group: { _id: "$start station name", trajets: { $sum: 1 } } },
  { $sort: { trajets: -1 } },
  { $limit: 5 }
])
```

| Station | Trajets |
| --- | ---: |
| Central Park S & 6 Ave | 114 |
| Lafayette St & E 8 St | 99 |
| Carmine St & 6 Ave | 95 |
| Broadway & E 14 St | 93 |
| E 17 St & Broadway | 86 |

### Q13

```javascript
db.trips.aggregate([
  {
    $group: {
      _id: "$usertype",
      trajets: { $sum: 1 },
      dureeMoyenne: { $avg: "$tripduration" }
    }
  }
])
```

`Customer` représente 1 989 trajets avec une moyenne de 2 610,71 secondes. `Subscriber` représente 8 011 trajets avec une moyenne de 762,36 secondes.

La moyenne des clients occasionnels est 3,4245 fois plus élevée. Ils peuvent utiliser le vélo pour une promenade plus longue, alors que les abonnés font davantage de trajets courts et réguliers.

### Q14

```javascript
db.trips.aggregate([
  {
    $group: {
      _id: { $dateTrunc: { date: "$start time", unit: "day" } },
      trajets: { $sum: 1 }
    }
  },
  { $sort: { _id: 1 } }
])
```

Le 1er janvier contient 6 348 départs et le 2 janvier en contient 3 652. Il y a donc 2 jours de départ, ce qui correspond à la plage observée dans la Q11.

### Q15

```javascript
db.trips.aggregate([
  { $group: { _id: { $hour: "$start time" }, trajets: { $sum: 1 } } },
  { $sort: { trajets: -1 } },
  { $limit: 5 }
])
```

Les cinq heures principales sont 13 h avec 1 061 trajets, 12 h avec 827, 11 h avec 778, 15 h avec 709 et 14 h avec 685.

Ce profil est concentré autour de midi et ne ressemble pas à un trajet domicile-travail classique. Le 1er janvier 2016 était un vendredi, mais surtout un jour férié.

### Q16

```javascript
db.trips.aggregate([
  {
    $bucket: {
      groupBy: "$tripduration",
      boundaries: [0, 300, 600, 1800, 3600, 1000000],
      output: { trajets: { $sum: 1 } }
    }
  }
])
```

| Durée | Trajets |
| --- | ---: |
| De 0 à moins de 300 secondes | 2 009 |
| De 300 à moins de 600 secondes | 3 136 |
| De 600 à moins de 1 800 secondes | 3 953 |
| De 1 800 à moins de 3 600 secondes | 652 |
| De 3 600 à moins de 1 000 000 secondes | 250 |

La tranche la plus peuplée est celle de 600 à moins de 1 800 secondes avec 3 953 trajets.

### Q17

```javascript
db.trips.aggregate([
  {
    $match: {
      $expr: { $eq: ["$start station id", "$end station id"] }
    }
  },
  { $count: "trajets" }
])
```

Le résultat est de 316 trajets en boucle.

### Q18

```javascript
db.trips.aggregate([
  {
    $group: {
      _id: {
        type: { $type: "$birth year" },
        usertype: "$usertype"
      },
      trajets: { $sum: 1 }
    }
  }
])
```

Les 8 011 abonnés ont une année de naissance de type entier. Les 1 989 clients occasionnels ont une chaîne à la place de l'année.

Le nombre de chaînes est exactement le nombre de `Customer` trouvé en Q13. Une comparaison numérique comme `{ "birth year": { $lt: 1950 } }` ignore silencieusement les chaînes. Le résultat ne représente donc pas toute la population.

### Q19

```javascript
db.trips.aggregate([
  { $match: { "birth year": { $type: "int" } } },
  {
    $group: {
      _id: null,
      ageMoyen: { $avg: { $subtract: [2016, "$birth year"] } },
      effectif: { $sum: 1 },
      ageMaximum: { $max: { $subtract: [2016, "$birth year"] } }
    }
  }
])
```

L'âge moyen est de 39,86 ans sur 8 011 trajets. L'âge maximal est de 131 ans, ce qui n'est pas crédible.

En production, je mettrais ce document de côté pour le vérifier. Sans correction possible, je l'exclurais des calculs d'âge en expliquant le filtre utilisé.

### Q20

```javascript
db.trips.countDocuments({ tripduration: { $gt: 10800 } })
db.trips.countDocuments({ tripduration: { $gt: 86400 } })

db.trips.find(
  {},
  { _id: 0, tripduration: 1, usertype: 1 }
).sort({ tripduration: -1 }).limit(3)
```

Il y a 54 trajets de plus de 3 heures et 9 trajets de plus de 24 heures.

Les trois durées les plus longues sont 326 222 secondes pour un `Subscriber`, 279 620 secondes pour un `Customer` et 173 357 secondes pour un `Customer`.

Ces durées peuvent venir d'un vélo rendu sans fermeture correcte du trajet, d'un incident ou d'une erreur de données. Elles ne ressemblent pas à des trajets normaux.

### Q21

```javascript
db.trips.aggregate([
  { $match: { tripduration: { $lte: 10800 } } },
  {
    $group: {
      _id: "$usertype",
      trajets: { $sum: 1 },
      dureeMoyenne: { $avg: "$tripduration" }
    }
  }
])
```

La nouvelle moyenne est de 1 717,93 secondes pour 1 948 `Customer`. Elle est de 648,59 secondes pour 7 998 `Subscriber`.

La moyenne baisse de 34,20 % pour les clients et de 14,92 % pour les abonnés. Le filtre retire 41 trajets `Customer`, contre seulement 13 trajets `Subscriber`.

Le filtre exclut 54 trajets sur 10 000, soit seulement 0,54 % du jeu. Cette petite quantité modifie pourtant fortement les moyennes.

Je communiquerais les valeurs filtrées avec la règle d'exclusion écrite clairement, car elles décrivent mieux un trajet normal.

### Q22

```javascript
// Pipeline A
[
  { $match: { usertype: "Subscriber" } },
  { $group: { _id: "$start station id", n: { $sum: 1 } } }
]

// Pipeline B
[
  {
    $group: {
      _id: { s: "$start station id", u: "$usertype" },
      n: { $sum: 1 }
    }
  },
  { $match: { "_id.u": "Subscriber" } }
]
```

Les deux plans examinent 10 000 documents. Dans les deux cas, le curseur transmet 8 011 documents au `$group` et le résultat contient 459 stations.

Les plans sont identiques. Dans le pipeline B, l'optimiseur comprend que `_id.u` vient directement de `usertype`. Il déplace donc le filtre avant le regroupement.

### Q23

```javascript
db.trips.aggregate([
  { $group: { _id: "$start station id", n: { $sum: 1 } } },
  { $match: { n: { $gt: 50 } } }
])
```

Les 10 000 documents traversent le `$group`. Le filtre dépend de `n`, qui est calculé par le regroupement. L'optimiseur ne peut donc pas déplacer ce `$match` avant le `$group`.

Le résultat contient 34 stations avec plus de 50 départs. La règle est de placer tôt les filtres qui utilisent des champs d'origine. Un filtre sur une valeur calculée doit rester après le calcul.

### Q24

```javascript
db.trips.aggregate([
  {
    $group: {
      _id: "$start station id",
      nom: { $first: "$start station name" },
      position: { $first: "$start station location" },
      departs: { $sum: 1 }
    }
  },
  { $merge: { into: "stations", whenMatched: "replace" } }
])
```

La collection contient 462 stations. Les trois premières sont `Central Park S & 6 Ave` avec 114 départs, `Lafayette St & E 8 St` avec 99 et `Carmine St & 6 Ave` avec 95.

### Q25

`$out` remplace entièrement la collection de destination. `$merge` peut ajouter ou modifier les documents correspondants sans supprimer obligatoirement les autres.

Pour un rafraîchissement quotidien incrémental, j'utiliserais `$merge`. Il permet de traiter seulement les nouvelles données puis de mettre à jour les résultats déjà présents.

### Q26

```javascript
db.trips.aggregate([
  { $group: { _id: "$end station id", arrivees: { $sum: 1 } } },
  { $sort: { arrivees: -1 } },
  { $limit: 5 },
  {
    $lookup: {
      from: "stations",
      localField: "_id",
      foreignField: "_id",
      as: "station"
    }
  },
  {
    $project: {
      nom: { $first: "$station.nom" },
      arrivees: 1
    }
  }
])
```

| Station d'arrivée | Arrivées |
| --- | ---: |
| E 17 St & Broadway | 96 |
| Central Park S & 6 Ave | 95 |
| Broadway & E 14 St | 91 |
| West St & Chambers St | 85 |
| W 21 St & 6 Ave | 85 |

`E 17 St & Broadway`, `Central Park S & 6 Ave` et `Broadway & E 14 St` apparaissent aussi dans le top des départs.

Une station qui reçoit beaucoup plus de vélos qu'elle n'en émet peut se remplir. L'opérateur doit alors déplacer des vélos vers les stations qui risquent d'être vides.

### Q27

```javascript
db.trips.find({
  "start station location": {
    $near: {
      $geometry: {
        type: "Point",
        coordinates: [-73.9855, 40.7580]
      },
      $maxDistance: 500
    }
  }
})
```

Le message obtenu est `unable to find index for $geoNear query`. `$near` doit calculer et trier les résultats par distance. MongoDB exige donc un index géospatial pour cette opération.

### Q28

```javascript
db.trips.createIndex({ "start station location": "2dsphere" })
```

La requête à moins de 500 mètres renvoie 148 trajets. Les cinq premiers noms sont quatre fois `W 45 St & 6 Ave`, puis `W 45 St & 8 Ave`.

`$near` les renvoie par distance croissante par rapport à Times Square.

### Q29

```javascript
db.trips.countDocuments({
  "start station location": {
    $near: {
      $geometry: {
        type: "Point",
        coordinates: [-73.9855, 40.7580]
      },
      $maxDistance: 500
    }
  }
})
```

MongoDB répond que `$geoNear`, `$near` et `$nearSphere` ne sont pas autorisés dans ce contexte, car ces opérateurs imposent un tri géospatial. `countDocuments` utilise une agrégation en interne et ce contexte n'accepte pas `$near`. Le message conseille d'utiliser `$geoWithin` si le tri n'est pas nécessaire.

```javascript
db.trips.countDocuments({
  "start station location": {
    $geoWithin: {
      $centerSphere: [
        [-73.9855, 40.7580],
        0.5 / 6378.1
      ]
    }
  }
})
```

Le résultat est de 148 trajets à moins de 500 mètres. En remplaçant `0.5` par `1`, le résultat est de 774 trajets à moins de 1 000 mètres.

### Q30

```javascript
db.stations.createIndex({ position: "2dsphere" })

db.stations.aggregate([
  {
    $geoNear: {
      near: {
        type: "Point",
        coordinates: [-73.9855, 40.7580]
      },
      key: "position",
      distanceField: "distance",
      maxDistance: 1000,
      spherical: true
    }
  },
  {
    $project: {
      _id: 0,
      nom: 1,
      distance: { $round: ["$distance", 0] },
      departs: 1
    }
  }
])
```

Le pipeline renvoie 34 stations. La plus proche est `W 45 St & 6 Ave`, à 256 mètres.

`$geoNear` doit être le premier stage car il utilise l'index géospatial pour rechercher et classer les documents par distance dès le début du pipeline.

### Q31

```javascript
db.trips.find({ "start station id": 476 }).explain("executionStats")
```

Avant l'index, le stage est `COLLSCAN`. MongoDB examine 10 000 documents et en renvoie 36.

```javascript
db.trips.createIndex({ "start station id": 1 })
```

Après l'index, le plan utilise `FETCH` puis `IXSCAN`. Il examine 36 clés, 36 documents et renvoie 36 documents.

Le rapport passe de `10000 / 36`, soit 277,78, à `36 / 36`, soit 1. La valeur idéale est proche de 1. Sans projection couverte, MongoDB doit encore charger les documents pour renvoyer leurs champs.

### Q32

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

Le profiler contient 2 entrées. La requête possède `op: "query"`, `ns: "citibike.trips"`, `millis: 3` et `planSummary: "COLLSCAN"`.

L'agrégation possède `op: "command"`, `ns: "citibike.trips"`, `millis: 9` et `planSummary: "COLLSCAN"`. Les deux opérations parcourent toute la collection.

### Q33

Le niveau 0 désactive le profiler. Le niveau 1 enregistre les opérations plus lentes que `slowms`. Le niveau 2 enregistre toutes les opérations.

En production, j'utiliserais le niveau 1 avec `slowms: 100` pour commencer. Le niveau 2 peut ralentir la base en enregistrant chaque opération et remplir rapidement la collection de profilage.

```javascript
db.system.profile.stats().capped
```

Le résultat est `true`. `system.profile` possède une taille fixe. Quand elle est pleine, les anciennes entrées sont remplacées par les nouvelles.

### Q34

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

Cette requête isole les opérations en `COLLSCAN` qui dépassent le seuil choisi dans `N`.

## Partie C — Réflexion

### R1

Je lancerais chaque matin à 6 h le pipeline de la Q24. Il calcule les données une seule fois puis utilise `$merge` pour mettre à jour la collection `stations`. Le tableau de bord lirait ensuite cette petite collection au lieu de refaire l'agrégation sur `trips` à chaque affichage.

Je créerais un index sur `{ departs: -1 }` pour afficher rapidement les stations les plus utilisées. Je garderais aussi le profiler au niveau 1 avec un seuil, par exemple `slowms: 100`, afin de repérer les requêtes réellement lentes sans enregistrer toutes les opérations.

La Q23 examine 10 000 documents alors que `stations` en contient 462. Le rapport est `10000 / 462`, soit 21,65. Une lecture du tableau de bord travaille donc sur environ 22 fois moins de documents, avant même de tenir compte de l'index.

Le compromis est que les données du tableau de bord ne sont pas instantanées. Elles peuvent avoir jusqu'à une journée de retard et il faut surveiller le bon fonctionnement du traitement de 6 h.

### R2

Je place un `$match` le plus tôt possible lorsqu'il utilise un champ présent dans les documents d'origine. L'optimiseur peut parfois le déplacer lui-même, comme en Q22 lorsque `_id.u` provient directement de `usertype`. Il ne peut pas le faire si le filtre dépend d'une valeur calculée par `$group` ou d'un champ supprimé par une étape précédente.

```javascript
const pipelineC = [
  { $project: { "start station id": 1 } },
  { $match: { usertype: "Subscriber" } },
  { $group: { _id: "$start station id", n: { $sum: 1 } } }
]

db.trips.explain("executionStats").aggregate(pipelineC)
```

Le plan obtenu contient `$cursor`, `$match`, puis `$group`. La projection est intégrée au curseur avec le stage `PROJECTION_SIMPLE`. Les 10 000 documents sont examinés et le pipeline renvoie 0 résultat.

L'optimiseur ne remonte donc pas le `$match` avant le `$project`. La frontière exacte est une étape qui supprime ou modifie le champ nécessaire au filtre. Déplacer le filtre changerait ici le résultat, car `usertype` n'existe plus après la projection.

### R3

Pour le rapport, j'écrirais la phrase suivante. La durée moyenne d'un trajet Citi Bike est de 858,03 secondes, soit 14,30 minutes, sur 9 946 trajets. Les 54 trajets de plus de 3 heures, qui représentent 0,54 % du jeu, ont été exclus.

La moyenne filtrée a été vérifiée avec cette commande.

```javascript
db.trips.aggregate([
  { $match: { tripduration: { $lte: 10800 } } },
  {
    $group: {
      _id: null,
      effectif: { $sum: 1 },
      moyenneSecondes: { $avg: "$tripduration" }
    }
  }
])
```

Le résultat est un effectif de 9 946 et une moyenne de `858.027548763322` secondes.

```javascript
db.trips.aggregate([
  {
    $group: {
      _id: null,
      effectif: { $sum: 1 },
      moyenneSecondes: { $avg: "$tripduration" },
      medianeSecondes: {
        $median: {
          input: "$tripduration",
          method: "approximate"
        }
      }
    }
  }
])
```

Sur les 10 000 trajets non filtrés, la moyenne est de `1129.9943` secondes et la médiane de `578.9428571428571` secondes, soit environ 9,65 minutes. La moyenne du jeu filtré est de `858.027548763322` secondes. La médiane est la plus robuste des trois valeurs, car quelques durées très élevées modifient fortement une moyenne, mais beaucoup moins la position centrale des données.

Donner seulement la moyenne brute de 1 129,99 secondes serait malhonnête, car les valeurs aberrantes sont connues. Seulement 0,54 % des trajets font passer la moyenne de 858,03 à 1 129,99 secondes. Ne pas annoncer le filtre ferait croire que le chiffre décrit correctement un trajet habituel.

### R4

`explain("executionStats")` étudie précisément une requête choisie. En Q31, il a montré un `COLLSCAN` avec 10 000 documents examinés pour 36 résultats, puis `IXSCAN` et `FETCH` avec seulement 36 clés et 36 documents après la création de l'index.

Le profiler observe les opérations réellement exécutées pendant une période. En Q32, il a enregistré deux opérations en `COLLSCAN`, une requête à 3 ms et une agrégation à 9 ms. Il permet donc de trouver les requêtes lentes de l'application, mais il donne moins de détails sur les étapes du plan que `explain`.

Si l'application est lente depuis 14 h, je commence par les logs pour chercher une erreur, un redémarrage ou un problème de connexion apparu à cette heure. Je regarde ensuite `mongostat` pour vérifier l'activité générale, les connexions, la mémoire et les files d'attente, avec un faible coût. J'active ensuite temporairement le profiler au niveau 1 avec un seuil pour identifier les opérations lentes réelles. Enfin, j'utilise `explain("executionStats")` sur les requêtes trouvées afin de vérifier leur plan et leurs index.

Cet ordre va du contrôle le moins ciblé et le moins coûteux vers l'analyse la plus précise. Le profiler ajoute des écritures dans `system.profile` et `executionStats` exécute réellement la requête, donc je ne les utilise qu'après avoir réduit les hypothèses possibles.
