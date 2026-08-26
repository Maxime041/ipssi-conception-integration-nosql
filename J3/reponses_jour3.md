# Réponses au TP Jour 3

Les réponses suivantes concernent uniquement les parties 0, 1 et 2. Toutes les sorties ont été relevées sur MongoDB 7.0 dans Docker.

## Partie 0  Monter le Replica Set

### Libérer le port 27017

```powershell
docker ps
docker stop mongo-ipssi mongo-express-ipssi
```

Les deux conteneurs du Jour 1 ont été arrêtés. Le port `27017` est alors disponible.

### Démarrer les trois nœuds

```powershell
docker compose -f docker-compose.rs.yml up -d
docker compose -f docker-compose.rs.yml ps
```

Les conteneurs `mongo1`, `mongo2` et `mongo3` sont démarrés avec `--replSet rs0` et `--oplogSize 128`.

### Q1

```powershell
docker exec mongo1 mongosh --quiet --eval 'printjson(db.hello())'
docker exec mongo1 mongosh --quiet --eval 'db.test.insertOne({ a: 1 })'
```

La sortie utile de `db.hello()` est la suivante.

```javascript
{
  isWritablePrimary: false,
  secondary: false,
  info: "Does not have a valid replica set config",
  isreplicaset: true
}
```

L'écriture renvoie le code `10107`, le `codeName` `NotWritablePrimary` et le message `not primary`. Le champ `primary` n'est pas présent. Le nœud n'est donc ni primary ni secondary, car le Replica Set n'est pas encore initialisé.

### Initialiser le Replica Set

Depuis le dossier `J3`, la commande suivante fonctionne dans PowerShell.

```powershell
cmd /c "docker exec -i mongo1 mongosh < init-rs.js"
```

### Q2

```powershell
docker exec mongo1 mongosh --quiet --eval 'rs.status().members.map(m => m.name + " " + m.stateStr).join(" | ")'
```

La sortie observée est la suivante.

```text
mongo1:27017 PRIMARY | mongo2:27017 SECONDARY | mongo3:27017 SECONDARY
```

`mongo1` est élu primary. Dans `init-rs.js`, sa priorité vaut `2`, alors que celles de `mongo2` et `mongo3` valent `1`.

### Charger les données

```powershell
curl.exe -L -o zips.json https://raw.githubusercontent.com/neelabalan/mongodb-sample-dataset/main/sample_training/zips.json
(Get-Content .\zips.json | Measure-Object -Line).Lines

docker cp zips.json mongo1:/tmp/zips.json
docker exec mongo1 mongoimport --db census --collection zips --drop --file /tmp/zips.json
```

Le fichier contient `29470` lignes. L'import annonce `29470 document(s) imported successfully` et `0 document(s) failed to import`.

### Q3

```javascript
db.zips.countDocuments({})
db.zips.distinct("state").length
db.zips.aggregate([
  { $group: { _id: null, total: { $sum: "$pop" } } }
])
```

La collection contient `29470` documents, `51` valeurs distinctes dans `state` et une population totale de `248709873`. Le nombre 51 correspond aux 50 États américains auxquels s'ajoute le district de Columbia.

### Q4

```javascript
db.zips.distinct("zip").length

db.zips.aggregate([
  { $group: { _id: "$zip", total: { $sum: 1 } } },
  { $match: { total: { $gt: 1 } } },
  { $sort: { _id: 1 } }
])
```

Il y a `29467` codes postaux distincts pour `29470` documents. Les codes `32350`, `42223` et `63673` apparaissent chacun deux fois.

```javascript
db.zips.createIndex({ zip: 1 }, { unique: true })
```

MongoDB renvoie le code `11000`, le `codeName` `DuplicateKey` et indique `dup key: { zip: "32350" }`. On ne peut donc pas créer cet index unique sans corriger les trois doublons.

### Q5

```javascript
db.zips.countDocuments({ pop: 0 })
```

Le résultat est `67`. Une population nulle n'est pas forcément une erreur, car un code postal peut représenter une zone sans habitant permanent ou un service postal particulier.

## Partie 1  Anatomie du Replica Set et de l'oplog

### Q6

```powershell
docker exec mongo1 mongosh --quiet --eval 'printjson(rs.conf().settings)'
```

`electionTimeoutMillis` vaut `10000` millisecondes et `heartbeatIntervalMillis` vaut `2000` millisecondes. Un secondary déclare donc le primary mort au bout de 10 secondes, alors qu'il l'interroge toutes les 2 secondes.

### Q7

```javascript
rs.status().members.map(member => ({
  name: member.name,
  stateStr: member.stateStr,
  health: member.health,
  lastHeartbeat: member.lastHeartbeat
}))
```

La sortie observée est la suivante.

```text
mongo1:27017  PRIMARY    health 1  lastHeartbeat null
mongo2:27017  SECONDARY  health 1  lastHeartbeat 2026-08-26T09:54:24.268Z
mongo3:27017  SECONDARY  health 1  lastHeartbeat 2026-08-26T09:54:24.268Z
```

En production, un champ `health` égal à `0` indique qu'un membre est injoignable. Le champ `lastHeartbeat` permet aussi de voir depuis quand aucune réponse récente n'a été reçue.

### Q8

```javascript
const localDb = db.getSiblingDB("local")
localDb.oplog.rs.stats().maxSize
localDb.oplog.rs.countDocuments({})
```

La taille maximale vaut `134217728` octets, soit exactement 128 Mio. Cette valeur vient de `--oplogSize 128` dans `docker-compose.rs.yml`. Sans ce réglage, MongoDB choisirait sa taille par défaut selon l'espace disponible, donc le résultat pourrait changer selon la machine.

Au moment de la mesure, l'oplog contenait `29507` entrées.

### Q9

```javascript
db.getSiblingDB("local").oplog.rs.countDocuments({
  op: "i",
  ns: "census.zips"
})
```

Le résultat est `29470`, exactement comme le nombre de documents importés. Même si `mongoimport` envoie des lots, l'oplog conserve une opération d'insertion par document.

### Q10

```javascript
db.getSiblingDB("local").oplog.rs.findOne(
  { op: "i", ns: "census.zips" },
  { op: 1, ns: 1, o: 1, ts: 1, wall: 1 }
)
```

La première entrée observée contient les informations suivantes.

```javascript
{
  op: "i",
  ns: "census.zips",
  o: {
    _id: ObjectId("5c8eccc1caa187d17ca6ed25"),
    city: "NEW SITE",
    zip: "35010",
    loc: { y: 32.941445, x: 85.951086 },
    pop: 19942,
    state: "AL"
  },
  ts: Timestamp({ t: 1787738022, i: 2 }),
  wall: ISODate("2026-08-26T09:53:42.916Z")
}
```

`op` décrit une insertion, `ns` indique la collection et `o` contient le document complet. `ts` est l'ordre logique de l'opération et `wall` sa date réelle. Comme `o` contient toujours le même `_id`, rejouer l'insertion ne crée pas un second document.

### Q11

```javascript
db.zips.updateMany(
  { state: "TX" },
  { $inc: { pop: 1 } }
)
```

MongoDB trouve et modifie `1676` documents.

```javascript
db.getSiblingDB("local").oplog.rs
  .find({ op: "u", ns: "census.zips" })
  .sort({ $natural: -1 })
  .limit(1)
```

Le champ `o` de l'entrée observée est le suivant.

```javascript
{
  "$v": 2,
  diff: {
    u: { pop: 20466 }
  }
}
```

Il ne contient pas `$inc`. L'oplog stocke la nouvelle valeur de `pop`, ce qui permet de rejouer l'opération sans augmenter une seconde fois la population.

### Q12

```javascript
const stats = db.getSiblingDB("local").oplog.rs.stats()
const moyenne = stats.size / stats.count
const operations = stats.maxSize / moyenne
const heures = operations / 300 / 3600

printjson({
  size: stats.size,
  count: stats.count,
  moyenne,
  operations,
  heures
})
```

La taille utilisée vaut `12020101` octets pour `31184` entrées. Une opération occupe donc en moyenne `385.46` octets. L'oplog peut contenir environ `348204` opérations.

À 300 écritures par seconde, la fenêtre vaut environ `0.3224` heure, soit 19 minutes et 21 secondes. Entre vendredi 18 h et lundi 9 h, il s'écoule 63 heures. Le secondary ne peut donc pas se rattraper avec cet oplog et doit effectuer une synchronisation initiale complète.

## Partie 2  Lire et écrire dans un Replica Set

### Q13

```powershell
docker exec mongo2 mongosh --quiet census --eval 'db.zips.countDocuments({})'
```

La lecture directe sur `mongo2` retourne `29470`. `mongosh` ajoute automatiquement `directConnection=true` lorsqu'il se connecte directement à un membre. La connexion utilise donc le membre demandé et l'ancienne commande `rs.secondaryOk()` n'est plus nécessaire dans ce cas. La documentation confirme ce [comportement de connexion directe](https://www.mongodb.com/docs/mongodb-shell/connect/).

### Q14

```powershell
docker exec mongo2 mongosh --quiet census --eval 'db.zips.insertOne({ test: 1 })'
```

MongoDB renvoie le code `10107`, le `codeName` `NotWritablePrimary` et le message `not primary`. Un secondary peut servir certaines lectures, mais seul le primary accepte les écritures.

### Q15

```javascript
rs.printSecondaryReplicationInfo()

const documents = Array.from(
  { length: 1000 },
  (_, index) => ({ _id: index, value: "test" })
)

db.getSiblingDB("census").charge.insertMany(documents)
rs.printSecondaryReplicationInfo()
```

Au repos, `mongo2` et `mongo3` ont un retard de `0` seconde. Juste après l'insertion des `1000` documents, les deux affichent `2 secs behind the primary`. Ils reviennent ensuite à `0` seconde. Cela montre que la réplication est asynchrone, même si le retard reste très court sur cette machine.

### Q16

```javascript
db.getMongo().setReadPref("primary")
db.zips.countDocuments({ state: "NY" })

db.getMongo().setReadPref("secondary")
db.zips.countDocuments({ state: "NY" })
```

Les deux lectures retournent `1596` documents. Une lecture sur secondary est acceptable pour des statistiques où un léger retard n'est pas grave. Elle est dangereuse juste après un paiement ou une modification de compte, car le secondary peut encore contenir une ancienne valeur.

## Partie 3  Failover

### Q17

```powershell
python watch_primary.py localhost:27018 40
docker stop mongo1
```

`mongo2` devient le nouveau PRIMARY après `0,268` seconde.

### Q18

Pendant la bascule, `mongo1` apparaît avec `stateStr: "(not reachable/healthy)"` et `health: 0`. Cela signifie que les autres membres ne peuvent plus le joindre.

### Q19

```powershell
docker start mongo1
```

Juste après son retour, `mongo1` est SECONDARY et le PRIMARY reste `mongo2`. Il redevient PRIMARY après `12,043` secondes, car sa priorité vaut `2` contre `1` pour les autres membres.

Depuis l'arrêt initial, le cluster a subi deux bascules. Il est d'abord passé de `mongo1` à `mongo2`, puis de `mongo2` à `mongo1`. Des priorités différentes peuvent donc provoquer une seconde coupure inutile au retour du nœud préféré.

### Q20

Trois documents ont été insérés sur `mongo2` pendant l'absence de `mongo1`. Après son retour, la commande suivante exécutée directement sur `mongo1` retourne `3`.

```powershell
docker exec mongo1 mongosh --quiet census --eval 'db.failover.countDocuments({ test: "absence-mongo1" })'
```

`mongo1` a récupéré ces écritures en rejouant l'oplog du Replica Set.

### Q21

```powershell
docker kill mongo1
```

`mongo3` devient PRIMARY après `10,397` secondes. La panne brutale est environ `39` fois plus lente que l'arrêt propre mesuré à `0,268` seconde.

Le résultat dépasse `electionTimeoutMillis` de `0,397` seconde. Ce petit écart vient du temps de l'élection et de l'intervalle de `300 ms` utilisé par le script de mesure.

### Q22

Les trois mesures sont regroupées dans [failover.md](failover.md). Une panne brutale représente environ 10 secondes d'indisponibilité du cluster. Ce délai reste inférieur aux 43 minutes par mois d'un SLA à 99,9 %, mais il faut aussi compter le temps de reconnexion de l'application.

### Q23

```powershell
docker stop mongo2 mongo3
```

Immédiatement après l'arrêt, `mongo1` se déclare encore PRIMARY. Quinze secondes plus tard, il est SECONDARY avec `myState: 2`.

Une lecture retourne toujours `1596` documents. Une écriture échoue avec le code `10107`, le `codeName` `NotWritablePrimary` et le message `not primary`.

Un Replica Set de trois membres a besoin de deux voix pour avoir la majorité. Il tolère donc une panne, mais pas deux. Avec quatre membres, la majorité est de trois voix, donc il ne tolère pas mieux les pannes qu'un groupe de trois membres.

## Partie 4  Write Concern et Read Concern

### Q24

```javascript
db.demo.insertOne(
  { q: 24, mode: "w1", a: 1 },
  { writeConcern: { w: 1 } }
)

db.demo.insertOne(
  { q: 24, mode: "majority", a: 2 },
  { writeConcern: { w: "majority" } }
)
```

Les deux écritures réussissent. Avec `w: 1`, seul le PRIMARY confirme l'écriture. Avec `w: "majority"`, une majorité des membres doit la confirmer.

Pendant une panne brutale, une écriture confirmée seulement par l'ancien PRIMARY pourrait disparaître si elle n'avait pas encore été répliquée avant l'élection.

### Q25

```javascript
db.demo.insertOne(
  { q: 25, a: 3 },
  { writeConcern: { w: 4, wtimeout: 3000 } }
)
```

La commande échoue après `4 ms` avec le code `100`, le `codeName` `UnsatisfiableWriteConcern` et le message `Not enough data-bearing nodes`. MongoDB répond immédiatement, car le Replica Set ne contient que trois membres qui stockent les données. Attendre trois secondes ne permettrait jamais d'obtenir quatre confirmations.

### Q26

Après l'arrêt de `mongo3`, l'écriture avec `w: "majority"` réussit. Celle avec `w: 3` échoue après `3019 ms` avec le code `64`, le `codeName` `WriteConcernFailed` et le message `waiting for replication timed out`.

Le décompte de l'expérience vaut `5`. Si l'échec voulait dire que rien n'avait été écrit, il devrait valoir `4`. L'écart est donc de `1` document.

L'erreur indique seulement que le niveau de confirmation demandé n'a pas été atteint. Le PRIMARY a quand même appliqué l'écriture. Une application qui la rejoue sans contrôle peut donc créer un doublon.

### Q27

```javascript
db.demo.insertOne(
  { q: 27, journal: true },
  { writeConcern: { w: "majority", j: true, wtimeout: 3000 } }
)
```

L'écriture réussit en `48 ms`. Le paramètre `j: true` demande que l'écriture soit enregistrée dans le journal sur disque. Cela protège mieux contre une coupure électrique simultanée, mais ajoute des accès disque et augmente le délai.

### Q28

`readConcern: "local"` peut retourner une écriture seulement présente sur le nœud interrogé. `readConcern: "majority"` ne retourne que des données confirmées par une majorité. Pour un utilisateur final, cela évite de voir une donnée qui pourrait ensuite être annulée après une bascule.

## Partie 5  Résilience de l'application

### Q29

```powershell
python writer.py "mongodb://localhost:27017,localhost:27018,localhost:27019/?replicaSet=rs0" 1 0
```

La commande échoue après environ 5 secondes avec `ServerSelectionTimeoutError`. La `Topology Description` est `ReplicaSetNoPrimary` et les hôtes essayés sont `mongo1:27017`, `mongo2:27017` et `mongo3:27017`.

Ces noms viennent de `init-rs.js` et de `rs.conf()`. Le driver découvre automatiquement tous les membres annoncés par le Replica Set. Depuis Windows, ces noms internes au réseau Docker ne sont pas résolus.

Sans `replicaSet=rs0`, le résultat reste un `ServerSelectionTimeoutError`, car le serveur annonce quand même son appartenance au set. Ce n'est donc pas le paramètre qui remplace la liste, mais la découverte du Replica Set.

Avec `mongodb://localhost:27017/?directConnection=true`, l'écriture réussit. `topology_type_name` vaut `Single` et `client.primary` vaut `None`. La connexion perd la découverte des autres membres et le failover automatique.

### Q30

```powershell
docker run --rm --network rslab_default -v "${PWD}:/app" -w /app python:3.12-slim sh -c 'pip install -q "pymongo==4.6.1" && python writer.py "mongodb://mongo1:27017,mongo2:27017,mongo3:27017/?replicaSet=rs0&retryWrites=true"'
```

Les cinq premières lignes sont dans [resilience.md](resilience.md). Les cinq écritures réussissent et le PRIMARY vu par l'application est `mongo1`.

### Q31

```powershell
docker kill mongo1
```

La sortie brute est conservée dans [resilience.md](resilience.md). Trois tentatives échouent avec `ServerSelectionTimeoutError`. Le script compte `22` réussites et `3` échecs.

Entre la dernière écriture terminée sur `mongo1` et la première terminée sur `mongo3`, l'application reste sans confirmation pendant environ `20,64` secondes. Le driver se reconnecte seul et le changement de PRIMARY apparaît à l'écriture numéro 25.

Cette durée dépasse la mesure du cluster de Q21, qui vaut `10,397` secondes. Le reste vient du délai entre deux écritures et du temps nécessaire au driver pour sélectionner le nouveau PRIMARY.

### Q32

```powershell
docker exec mongo1 mongosh --quiet --eval 'rs.stepDown(20)'
```

Pendant la panne brutale, `retryWrites=true` et `retryWrites=false` donnent tous les deux `1` échec. L'écart est `0`, car aucun PRIMARY n'existe pendant la bascule et chaque tentative attend jusqu'à `serverSelectionTimeoutMS=5000`.

Avec `rs.stepDown(20)`, l'essai rapproché donne `5000` réussites et `0` échec avec le retry. Sans le retry, il donne `4999` réussites et `1` échec. L'erreur exacte est `WriteError`, code `189`, avec le message `Not primary while writing to census.heartbeat`.

`retryWrites` protège donc contre une erreur courte alors qu'un nouveau PRIMARY est rapidement disponible. Il ne peut pas supprimer une période pendant laquelle le cluster n'a aucun PRIMARY.

Une écriture rejouable doit être confirmée et concerner une opération prise en charge, comme `insertOne`, `updateOne` ou `deleteOne`. MongoDB utilise l'identifiant de session et le numéro de transaction pour reconnaître une seconde tentative et éviter un doublon. `updateMany` et `deleteMany` ne sont pas rejoués automatiquement, car ils peuvent avoir modifié seulement une partie des documents avant l'erreur. La [documentation officielle sur les retryable writes](https://www.mongodb.com/docs/manual/core/retryable-writes/) confirme cette liste.

### Q33

Le premier scénario compte `22` réussites et `22` documents. L'écart est `0`.

Avec `w: "majority"`, le résultat reste `24` réussites et `24` documents. L'écart est encore `0`.

Lors d'une panne serveur brutale, le service est indisponible en écriture pendant environ `20,64` secondes et perd au plus `0` écriture confirmée, à condition d'utiliser `w: "majority"`.

## Partie 6  Réflexion

### R1

Après l'ajout de `mongo4`, les quatre membres sont en bonne santé. Lorsque `mongo3` et `mongo4` sont arrêtés, `mongo1` finit par devenir SECONDARY et l'écriture échoue avec `NotWritablePrimary`.

Avec trois membres et une seule panne, l'écriture avec `w: "majority"` avait réussi en Q26. Avec quatre membres et deux pannes, elle échoue, car la majorité demande trois voix. Le quatrième membre n'améliore donc pas la tolérance aux pannes.

Avec un budget de quatre machines, je garderais trois membres MongoDB et j'utiliserais la quatrième machine pour les sauvegardes ou la supervision.

```powershell
docker exec mongo1 mongosh --quiet --eval 'rs.remove("mongo4:27017")'
docker rm -f mongo4
```

### R2

La réplication protège la disponibilité et conserve plusieurs copies des mêmes données. Le sharding répartit des données différentes sur plusieurs groupes pour augmenter la capacité et répartir la charge.

Pour trois shards, il faut trois Config Servers, deux `mongos` et trois nœuds par shard. Le total vaut donc `3 + 2 + 3 × 3 = 14` machines. Sans réplication, la perte d'un seul nœud rendrait indisponible toute la partie des données stockée sur son shard.

### R3

Avec `electionTimeoutMillis = 10000`, la panne brutale dure `10,397` secondes. Avec `2000`, elle dure `1,189` seconde. La seconde bascule est environ `8,7` fois plus rapide et non exactement cinq fois, car le dernier heartbeat et le temps propre à l'élection ne tombent pas au même instant.

Un délai trop bas transforme une coupure réseau courte en élection inutile. Par exemple, un problème réseau de trois secondes dépasse un timeout de deux secondes et peut provoquer une nouvelle bascule.

Je garderais `10000 ms`. Cela ajoute environ `9,2` secondes sur la panne mesurée, mais évite qu'un simple incident réseau de trois secondes déclenche une élection. La valeur d'origine a été restaurée après le test.

### R4

Une panne brutale rend les écritures indisponibles pendant environ `20,64` secondes côté application. Le cluster élit pourtant son nouveau PRIMARY en `10,397` secondes et une erreur de write concern peut laisser `1` écriture appliquée sans confirmation.

Annoncer seulement les `10,397` secondes serait incomplet. L'utilisateur dépend aussi de la reconnexion du driver. De plus, l'erreur de Q26 ne permet pas de savoir simplement si l'écriture existe déjà, ce qui doit être géré par l'application.
