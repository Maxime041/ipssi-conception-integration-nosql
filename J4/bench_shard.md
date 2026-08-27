# Mesures de sharding

Toutes les mesures ont été faites depuis le conteneur `mongos` avec MongoDB 7.0.40.

## Distribution avec la clé state

Commande utilisée après 30 secondes.

```javascript
db.zips.getShardDistribution()
```

Résultat obtenu.

| Shard | Documents affichés | Chunks | Pourcentage affiché |
| --- | ---: | ---: | ---: |
| shardA | 9 242 | 1 | 23,87 % |
| shardB | 29 470 | 1 | 76,12 % |
| Total | 38 712 | 2 | 100 % |

La répartition affichée n'est pas équilibrée. Le total contient encore les documents orphelins créés pendant la migration du chunk vers `shardA`.

## Frontières des chunks

Résultat avant les découpages manuels.

```text
shardA [MinKey -> KY]
shardB [KY -> MaxKey]
```

Résultat après les quatre `splitAt`.

```text
shardA [MinKey -> FL]
shardA [FL -> KY]
shardB [KY -> MI]
shardB [MI -> NY]
shardB [NY -> TX]
shardB [TX -> MaxKey]
```

## Distribution après les découpages

Commandes utilisées.

```javascript
["FL", "MI", "NY", "TX"].forEach(s =>
  sh.splitAt("census.zips", { state: s })
)

db.zips.getShardDistribution()
```

Résultat obtenu après une minute.

| Shard | Documents affichés | Chunks | Pourcentage affiché |
| --- | ---: | ---: | ---: |
| shardA | 9 242 | 2 | 23,87 % |
| shardB | 29 470 | 4 | 76,12 % |
| Total | 38 712 | 6 | 100 % |

Le nombre de chunks passe de 2 à 6. Le pourcentage ne change pas. Le mouvement est donc de 0 point pour les deux shards.

Les cinq États qui contiennent le plus de codes postaux sont les suivants.

| État | Documents |
| --- | ---: |
| TX | 1 676 |
| NY | 1 596 |
| CA | 1 523 |
| PA | 1 458 |
| IL | 1 240 |

## Comptages

Commandes utilisées.

```javascript
db.zips.countDocuments({})
db.zips.estimatedDocumentCount()
```

Résultat obtenu juste après la migration.

```text
countDocuments = 29470
estimatedDocumentCount = 38712
écart = 9242
```

Le paramètre a aussi été lu directement sur `shardA`.

```javascript
db.adminCommand({ getParameter: 1, orphanCleanupDelaySecs: 1 })
```

```text
orphanCleanupDelaySecs = 900
```

Vérification après le nettoyage automatique.

```text
countDocuments = 29470
estimatedDocumentCount = 29470
```

La valeur estimée est donc revenue au nombre réel de documents une fois les orphelins supprimés.

## Explain avec la clé state

### Filtre sur state

```javascript
db.zips.find({ state: "NY" }).explain("executionStats")
```

| Mesure | Résultat |
| --- | --- |
| Stage racine | SINGLE_SHARD |
| Shards interrogés | shardB |
| nReturned | 1 596 |
| totalDocsExamined | 1 596 |
| totalKeysExamined | 1 596 |

### Filtre sur city

```javascript
db.zips.find({ city: "NEW YORK" }).explain("executionStats")
```

| Mesure | Résultat |
| --- | --- |
| Stage racine | SHARD_MERGE |
| Shards interrogés | shardA et shardB |
| nReturned | 40 |
| totalDocsExamined | 38 712 |
| totalKeysExamined | 0 |

Le rapport `totalDocsExamined / nReturned` vaut `38712 / 40`, soit `967,8`.

## Distribution avec la clé hachée

Commande de création.

```javascript
sh.shardCollection("census.zips_hashed", { _id: "hashed" })
```

Résultat obtenu après l'import.

| Shard | Documents | Chunks | Pourcentage |
| --- | ---: | ---: | ---: |
| shardA | 14 517 | 2 | 49,26 % |
| shardB | 14 953 | 2 | 50,73 % |
| Total | 29 470 | 4 | 100 % |

Les deux comptages renvoient `29 470`. Il n'y a donc aucun écart sur cette collection.

## Explain avec la clé hachée

```javascript
db.zips_hashed.find({ state: "NY" }).explain("executionStats")
```

| Mesure | Résultat |
| --- | --- |
| Stage racine | SHARD_MERGE |
| Shards interrogés | shardA et shardB |
| nReturned | 1 596 |
| totalDocsExamined | 29 470 |
| totalKeysExamined | 0 |
