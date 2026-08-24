# Réponses au TP Jour 1

Les nombres ci-dessous ont été obtenus avec le jeu de données officiel de 25 359 restaurants. Ils ont été vérifiés dans le conteneur Docker MongoDB 7.0.

## Partie 0  Mise en place de l'environnement

### 0.1 Lancer l'infrastructure

Le fichier `docker-compose.yml` se trouve dans le même dossier que ce document. Depuis le dossier `J1`, les commandes sont les suivantes.

```bash
docker compose up -d
docker compose ps
```

Les conteneurs `mongo-ipssi` et `mongo-express-ipssi` doivent apparaître en cours d'exécution.

### 0.2 Récupérer le jeu de données

```bash
curl -L -o primer-dataset.json https://raw.githubusercontent.com/mongodb/docs-assets/primer-dataset/primer-dataset.json
wc -l primer-dataset.json
```

Le fichier obtenu contient exactement `25359` lignes.

### 0.3 Importer les données dans MongoDB

```bash
docker cp primer-dataset.json mongo-ipssi:/tmp/primer-dataset.json

docker exec mongo-ipssi mongoimport \
  --username admin --password ipssi2025 --authenticationDatabase admin \
  --db nyc --collection restaurants --drop --file /tmp/primer-dataset.json
```

L'option `--drop` vide d'abord la collection si elle existe déjà. Cela permet de refaire l'import sans doubler les documents.

### 0.4 Se connecter et contrôler l'import

```bash
docker exec -it mongo-ipssi mongosh -u admin -p ipssi2025 --authenticationDatabase admin
```

```javascript
use nyc
db.restaurants.countDocuments({})
```

Le résultat du point de contrôle P0 est `25359`.

```javascript
db.restaurants.findOne()
```

Le premier document est `Morris Park Bake Shop`. On retrouve bien les champs `address`, `borough`, `cuisine`, `grades`, `name` et `restaurant_id`. Mongo Express est accessible à l'adresse `http://localhost:8081` avec l'identifiant `admin` et le mot de passe `ipssi2025`.

## Partie 1  Lecture et opérateurs

### Q1

```javascript
db.restaurants.countDocuments({})
```

Il y a exactement `25359` restaurants.

### Q2

```javascript
db.restaurants.distinct("cuisine").length
```

Il y a `85` types de cuisine distincts.

### Q3

```javascript
db.restaurants.countDocuments({ borough: "Brooklyn" })
```

Il y a `6086` restaurants dans Brooklyn.

### Q4

```javascript
db.restaurants.countDocuments({ cuisine: "French" })
```

Il y a `344` restaurants dont la cuisine est exactement `French`.

### Q5

```javascript
db.restaurants.countDocuments({
  borough: "Manhattan",
  cuisine: "Italian"
})
```

Il y a `621` restaurants à la fois dans Manhattan et de cuisine Italian.

### Q6

```javascript
db.restaurants.countDocuments({
  borough: "Bronx",
  cuisine: "Chinese"
})
```

Il y a `323` restaurants à la fois dans Bronx et de cuisine Chinese.

### Q7

```javascript
db.restaurants.countDocuments({ name: "Subway" })
```

Il y a `421` restaurants dont le nom est exactement `Subway`.

```javascript
db.restaurants.find(
  { name: "Subway" },
  { name: 1, borough: 1, _id: 0 }
).limit(3)
```

```javascript
{ name: "Subway", borough: "Manhattan" }
{ name: "Subway", borough: "Manhattan" }
{ name: "Subway", borough: "Queens" }
```

### Q8

```javascript
db.restaurants.countDocuments({
  cuisine: { $in: ["Japanese", "Korean", "Thai", "Indian"] }
})
```

Le résultat est `1623` restaurants.

### Q9

#### Q9 a

```javascript
db.restaurants.countDocuments({ name: /BBQ/ })
```

Le résultat est `0`.

#### Q9 b

```javascript
db.restaurants.countDocuments({ name: /BBQ/i })
```

Le résultat est `73`.

#### Q9 c

L'écart est de `73` restaurants. La première recherche ne trouve rien, car les noms sont écrits `Bbq` et non `BBQ`.

```javascript
db.restaurants.find(
  { name: /BBQ/i },
  { name: 1, borough: 1, _id: 0 }
).limit(3)
```

```javascript
{ name: "Dallas Bbq", borough: "Manhattan" }
{ name: "Dallas Bbq", borough: "Manhattan" }
{ name: "Virgil'S Bbq", borough: "Manhattan" }
```

#### Q9 d

```javascript
db.restaurants.countDocuments({ name: /House/ })
db.restaurants.countDocuments({ name: /House/i })
```

Les deux résultats sont `387` et `503`. L'écart est donc de `116`.

```javascript
db.restaurants.find(
  { name: /house/ },
  { name: 1, borough: 1, _id: 0 }
).limit(3)
```

```javascript
{ name: "Peter Luger Steakhouse", borough: "Brooklyn" }
{ name: "Roadhouse Restaurant", borough: "Staten Island" }
{ name: "Sammy'S Steakhouse", borough: "Manhattan" }
```

La recherche insensible à la casse trouve aussi `house` dans des mots comme `Steakhouse` ou `Roadhouse`. Elle ne cherche donc pas seulement le mot `House`.

#### Q9 e

Je choisirais la version insensible à la casse pour garder aussi les restaurants écrits Bbq. En production, j’utiliserais plutôt un index texte et une recherche textuelle, plus efficace qu’une expression régulière qui parcourt toute la collection.

### Q10

```javascript
db.restaurants.countDocuments({
  "address.zipcode": "10462"
})
```

Il y a `150` restaurants dans le code postal `10462`.

### Q11

```javascript
db.restaurants.findOne(
  { restaurant_id: "30075445" },
  { name: 1, _id: 0 }
)
```

```javascript
{ name: "Morris Park Bake Shop" }
```

## Partie 2  Tableaux et sous-documents

### Q12

```javascript
db.restaurants.countDocuments({
  "grades.score": { $gt: 50 }
})
```

Il y a `349` restaurants avec au moins un score strictement supérieur à 50.

### Q13

```javascript
db.restaurants.countDocuments({ "grades.grade": "C" })
```

La première requête renvoie `2708` restaurants.

```javascript
db.restaurants.countDocuments({ "grades.0.grade": "C" })
```

La deuxième requête renvoie `220` restaurants. L'écart est de `2488`.

L'entrée d'indice 0 est la plus récente. La première requête regarde tout l'historique, alors que la deuxième regarde seulement la dernière inspection. Je choisirais donc la deuxième requête, avec `220` restaurants.

### Q14

```javascript
db.restaurants.countDocuments({
  grades: { $size: 0 }
})
```

Il y a `738` restaurants dont le tableau `grades` est vide. Cela peut être un restaurant pas encore inspecté ou des données manquantes.

### Q15

```javascript
db.restaurants.countDocuments({
  "grades.5": { $exists: true }
})
```

Il y a `3864` restaurants qui possèdent au moins 6 notes. L'index 5 correspond simplement à la sixième note.

### Q16

```javascript
db.restaurants.countDocuments({
  "grades.0.grade": "A"
})
```

Il y a `20687` restaurants dont la première note vaut A.

### Q17

La requête naïve est la suivante.

```javascript
db.restaurants.countDocuments({
  "grades.grade": "B",
  "grades.score": { $gt: 20 }
})
```

Elle renvoie `4908` restaurants.

```javascript
db.restaurants.countDocuments({
  grades: {
    $elemMatch: {
      grade: "B",
      score: { $gt: 20 }
    }
  }
})
```

La requête avec `$elemMatch` renvoie `4280` restaurants. L'écart est de `628`.

Dans la requête naïve, le grade B peut être dans une note et le score supérieur à 20 dans une autre. `$elemMatch` vérifie les deux conditions sur la même note. La bonne réponse est donc `4280`.

### Q18

```javascript
db.restaurants.countDocuments({
  "grades.score": { $lt: 0 }
})
```

Il y a `13` restaurants avec au moins un score négatif. Un score négatif n'a pas de sens, c'est donc une erreur dans les données.

La moyenne avec les scores négatifs est obtenue ainsi.

```javascript
db.restaurants.aggregate([
  { $unwind: "$grades" },
  { $group: { _id: null, moy: { $avg: "$grades.score" } } }
])
```

Le résultat est `11.434842161583735`.

```javascript
db.restaurants.aggregate([
  { $unwind: "$grades" },
  { $match: { "grades.score": { $gte: 0 } } },
  { $group: { _id: null, moy: { $avg: "$grades.score" } } }
])
```

Sans les scores négatifs, la moyenne est `11.436572235838051`. Le calcul de l'écart donne `0.015129848141927374 %`, soit environ `0.01513 %`.

L'écart est très faible. Ce n'est donc pas urgent pour la moyenne générale, mais il faut quand même corriger ces 13 erreurs.

### Q19

```javascript
db.restaurants.find(
  { "grades.score": { $exists: true } },
  { name: 1, "grades.score": 1, _id: 0 }
).sort({ "grades.score": -1 }).limit(1)
```

Le restaurant est `Murals On 54/Randolphs'S`. Sa note maximale est `131`.

## Partie 3  Création et mise à jour

### Q20

J'utilise les initiales MD dans le nom du restaurant.

```javascript
db.restaurants.insertOne({
  name: "Restaurant MD",
  borough: "Montpellier",
  cuisine: "French",
  address: {
    coord: [3.8767, 43.6108]
  },
  grades: [
    { grade: "A", score: 7, date: new Date() }
  ]
})
```

L'insertion est confirmée avec `acknowledged: true`. Le total passe de `25359` à `25360` restaurants.

```javascript
db.restaurants.findOne(
  { name: "Restaurant MD" },
  { _id: 0 }
)
```

La recherche retrouve bien le restaurant avec Montpellier, la cuisine French, les bonnes coordonnées et une note A de score 7.

### Q21

```javascript
db.restaurants.updateOne(
  { restaurant_id: "30075445" },
  {
    $push: {
      grades: { grade: "A", score: 3, date: new Date() }
    }
  }
)
```

La commande renvoie `matchedCount: 1` et `modifiedCount: 1`.

```javascript
db.restaurants.findOne({
  restaurant_id: "30075445"
}).grades.length
```

Le restaurant possède maintenant `6` notes.

### Q22

```javascript
db.restaurants.updateMany(
  { "grades.score": { $gt: 50 } },
  { $set: { risque: "eleve" } }
)
```

La commande renvoie `matchedCount: 349` et `modifiedCount: 349`.

### Q23

```javascript
db.restaurants.updateMany(
  { cuisine: "French" },
  { $set: { label_qualite: true } }
)
```

La commande renvoie `matchedCount: 345` et `modifiedCount: 345`. Il y en avait 344 au départ et la Q20 en a ajouté un autre.

## Partie 4  Suppression et qualité des données

### Q24

```javascript
db.restaurants.countDocuments({ borough: "Missing" })
```

Il y a `51` restaurants dont le borough vaut `Missing`.

### Q25

```javascript
db.restaurants.deleteMany({ borough: "Missing" })
```

La commande renvoie `deletedCount: 51`.

```javascript
db.restaurants.countDocuments({})
```

Il reste exactement `25309` restaurants.

### Q26

```javascript
db.restaurants.countDocuments({
  grades: { $size: 0 }
})
```

La Q14 donnait 738 tableaux vides. Avec le nombre de la Q14, le calcul demandé donne `(738 / 25309) * 100`, soit environ `2.916 %`. En vérifiant la base après la Q25, un de ces restaurants avait aussi le borough `Missing` et a été supprimé. Il en reste donc réellement `737`.

```javascript
(737 / 25309) * 100
```

Ils représentent environ `2.912 %` des restaurants actuels.

Les documents `Missing` sont supprimés car leur arrondissement est impossible à retrouver. Les restaurants sans note sont gardés, car ils peuvent encore être inspectés plus tard.

## Partie 5  Automatisation et export

### Q27

Le fichier `rapport.js` contient le script demandé. Il peut être lancé avec la commande suivante.

```powershell
docker exec -i mongo-ipssi mongosh -u admin -p ipssi2025 --authenticationDatabase admin nyc < rapport.js
```

Le rapport affiche ce résultat.

```text
Nombre total de restaurants
25309

Top 5 des cuisines
1. American 6173
2. Chinese 2412
3. Café/Coffee/Tea 1210
4. Pizza 1162
5. Italian 1069

Nombre de restaurants par arrondissement
Bronx 2338
Brooklyn 6086
Manhattan 10259
Montpellier 1
Queens 5656
Staten Island 969
```

La Q1 donnait `25359` restaurants. La Q20 en a ajouté un, ce qui a fait passer le total à 25360. Les Q21, Q22 et Q23 ont seulement modifié des documents. La Q25 en a supprimé 51, donc le total final est `25309`. L'écart avec la Q1 est de `-50` et le nouvel arrondissement est `Montpellier`.

### Q28

```bash
docker exec mongo-ipssi mongoexport \
  --username admin --password ipssi2025 --authenticationDatabase admin \
  --db nyc --collection restaurants \
  --query '{"borough":"Staten Island"}' \
  --out /tmp/staten_island.json

docker cp mongo-ipssi:/tmp/staten_island.json ./staten_island.json
wc -l staten_island.json
```

L'export contient exactement `969` lignes.

## Partie 6  Réflexion

### R1

Le Volume est visible avec les `25359` restaurants présents au départ dans la Q1.  
La Variété apparaît avec les `85` types de cuisine trouvés dans la Q2.  
La Véracité est visible avec les `13` restaurants qui ont un score négatif dans la Q18.  
Ces erreurs changent la moyenne de seulement `0.01513 %` dans la Q18.  
Enfin, la Valeur apparaît avec les `349` restaurants à risque identifiés dans la Q22.

### R2

Parmi les `25359` restaurants de la Q1, je prends Morris Park Bake Shop, dont l'identifiant est `30075445` dans la Q11.  
Avec la cohérence C, l'usager peut avoir une erreur temporaire, mais il ne voit pas une ancienne information.  
Avec la disponibilité A, le site reste accessible, mais il peut encore afficher le restaurant comme ouvert.  
Pour un service de santé publique, je choisirais la cohérence.  
J'accepte donc une courte indisponibilité pour éviter de montrer une information dangereuse.

### R3

Avec la version actuelle de `mongosh`, la taille se mesure avec la commande suivante.

```javascript
const restaurant = db.restaurants.findOne({
  restaurant_id: "30075445"
})

bsonsize(restaurant)
bsonsize(restaurant) / restaurant.grades.length
```

La Q15 montre que `3864` restaurants ont au moins 6 notes, et le restaurant de la Q21 en possède maintenant `6`.  
Son document fait `524` octets, soit environ `87.33` octets par note avec le calcul demandé.  
Avec 520 notes, il ferait environ `45413` octets, soit environ 44 Ko.  
La limite d'un document BSON est de `16 Mo`, donc le modèle embarqué tient largement dans ce cas.  
Son avantage est de récupérer le restaurant et ses notes en une seule lecture.  
Je passerais à un modèle référencé vers 100 000 notes, soit environ 8,7 Mo, pour garder une marge avant la limite.
