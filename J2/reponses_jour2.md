# Réponses au TP Jour 2

Les résultats ont été vérifiés dans le conteneur Docker MongoDB 7.0 avec les deux fichiers officiels du TP.

## Partie 0  Import des données réelles

### Télécharger les fichiers

```powershell
curl.exe -L -o movies.json https://raw.githubusercontent.com/neelabalan/mongodb-sample-dataset/main/sample_mflix/movies.json
curl.exe -L -o comments.json https://raw.githubusercontent.com/neelabalan/mongodb-sample-dataset/main/sample_mflix/comments.json

(Get-Content .\movies.json | Measure-Object -Line).Lines
(Get-Content .\comments.json | Measure-Object -Line).Lines
```

Les fichiers contiennent exactement `23539` films et `50304` commentaires.

### Importer les fichiers

```powershell
docker cp movies.json mongo-ipssi:/tmp/movies.json
docker cp comments.json mongo-ipssi:/tmp/comments.json

docker exec mongo-ipssi mongoimport -u admin -p ipssi2025 --authenticationDatabase admin --db mflix --collection movies --drop --file /tmp/movies.json
docker exec mongo-ipssi mongoimport -u admin -p ipssi2025 --authenticationDatabase admin --db mflix --collection comments --drop --file /tmp/comments.json
```

Les deux imports se terminent sans erreur. MongoDB importe `23539` documents dans `movies` et `50304` dans `comments`.

### Contrôle P0

```javascript
use mflix
db.movies.countDocuments({})
db.comments.countDocuments({})
```

Les résultats sont `23539` films et `50304` commentaires.

```javascript
db.movies.findOne()
db.comments.findOne()
```

Dans `movies`, on retrouve les tableaux `genres`, `cast` et `directors`, ainsi que les sous-documents `imdb`, `tomatoes` et `awards`. Dans `comments`, le champ `movie_id` contient la référence vers un film.

## Partie 1  Modélisation et intégrité référentielle

### Q1

```javascript
db.movies.countDocuments({})
db.comments.countDocuments({})
db.movies.distinct("genres").length
```

Il y a `23539` films, `50304` commentaires et `25` genres distincts.

### Q2

```javascript
db.comments.aggregate([
  {
    $lookup: {
      from: "movies",
      localField: "movie_id",
      foreignField: "_id",
      as: "film"
    }
  },
  { $match: { film: { $size: 0 } } },
  { $count: "total" }
])
```

Il y a exactement `9224` commentaires orphelins.

### Q3

```javascript
db.comments.aggregate([
  { $group: { _id: "$movie_id" } },
  { $count: "total" }
])
```

Il y a `14245` identifiants de films distincts référencés par au moins un commentaire.

### Q4

#### Q4 a

```javascript
const filmsAvecCompteur = db.movies.countDocuments({
  num_mflix_comments: { $exists: true }
})

filmsAvecCompteur
(filmsAvecCompteur / db.movies.countDocuments({})) * 100
```

Le champ `num_mflix_comments` est présent dans `15740` films, soit environ `66.87 %` du total.

#### Q4 b

```javascript
const pelham = db.movies.findOne({
  title: "The Taking of Pelham 1 2 3"
})

pelham.num_mflix_comments
db.comments.countDocuments({ movie_id: pelham._id })
```

Le compteur stocké vaut `437`, mais le nombre réel de commentaires est `161`.

#### Q4 c

```javascript
437 - 161
((437 - 161) / 161) * 100
```

L'écart est de `276` commentaires, soit environ `171.43 %` du nombre réel. Le compteur stocké surestime donc le résultat.

#### Q4 d

Le site affiche 437 commentaires, mais l'utilisateur n'en trouve que 161 après avoir cliqué. Un compteur pré-calculé peut donc devenir faux s'il n'est pas mis à jour après chaque ajout ou suppression. Il faut le synchroniser ou le recalculer régulièrement.

### Q5

```javascript
db.movies.countDocuments({
  year: { $type: "string" }
})
```

Il y a `37` films dont l'année est stockée comme une chaîne. La recherche `{ year: { $gte: 2000 } }` compare des nombres et ignore donc ces chaînes, même si elles contiennent une année comme `"2005"`.

### Q6

```javascript
db.movies.countDocuments({
  "imdb.rating": ""
})
```

Il y a `61` films dont la note IMDB est une chaîne vide. Une moyenne attend des nombres, donc ces valeurs sont ignorées ou peuvent provoquer une erreur dans l'application. La moyenne ne représente alors pas tous les films.

## Partie 2  Indexation et mesures

Les requêtes ont été exécutées dans l'ordre du TP. Avant la question 7, la collection avait seulement l'index automatique `_id_`.

### Q7

#### Q7 a

```javascript
db.movies.find({ genres: "Film-Noir" }).explain("executionStats")
```

Le stage est `COLLSCAN`. MongoDB examine `23539` documents et retourne `105` films.

#### Q7 b

```javascript
db.movies.createIndex({ genres: 1 })
db.movies.find({ genres: "Film-Noir" }).explain("executionStats")
```

MongoDB crée automatiquement un index multi-clés, car `genres` est un tableau. Le résultat contient `FETCH` et `IXSCAN`. Seulement `105` documents sont examinés pour `105` films retournés.

### Q8

#### Q8 a

```javascript
const filtre = {
  genres: "Drama",
  year: { $gte: 2000 }
}

db.movies.countDocuments(filtre)
```

Il y a `7761` films qui correspondent au filtre.

#### Q8 b

```javascript
db.movies.find(filtre)
  .sort({ "imdb.rating": -1 })
  .explain("executionStats")

db.movies.createIndex({
  genres: 1,
  "imdb.rating": -1,
  year: 1
})
```

L'ordre ESR donne d'abord `genres` pour l'égalité, puis `imdb.rating` pour le tri et enfin `year` pour l'intervalle. Avant cet index composé, MongoDB examine `13789` documents et utilise un stage `SORT`.

#### Q8 c

```javascript
db.movies.find(filtre)
  .sort({ "imdb.rating": -1 })
  .explain("executionStats")
```

Après l'index, les stages sont `FETCH` et `IXSCAN`. Il n'y a plus de stage `SORT`, donc le tri n'est plus fait en mémoire. MongoDB examine `7761` documents et retourne `7761` films.

### Q9

#### Q9 a

```javascript
db.movies.countDocuments({
  title: /Godfather/
})
```

La regex trouve `5` films.

#### Q9 b

```javascript
db.movies.createIndex({
  title: "text",
  plot: "text"
})

db.movies.countDocuments({
  $text: { $search: "godfather" }
})
```

La recherche texte trouve `12` films. Son explain contient `TEXT_MATCH`, `FETCH` et `IXSCAN`. MongoDB examine `12` documents et en retourne `12`.

#### Q9 c

```javascript
db.movies.find(
  {
    $text: { $search: "godfather" },
    title: { $not: /Godfather/ }
  },
  { _id: 0, title: 1, plot: 1 }
)
```

La différence est de `7` films. Par exemple, la recherche texte trouve `Jane Austen's Mafia!`, `The Nutcracker in 3D` et `C(r)ook`. Le mot godfather est présent dans leur résumé et pas dans leur titre.

#### Q9 d

```javascript
db.movies.countDocuments({
  $text: { $search: "godfathers" }
})

db.movies.countDocuments({
  title: /Godfathers/
})
```

La recherche texte avec le pluriel retourne encore `12` films. Cela montre que MongoDB ramène les mots à une forme proche grâce au stemming. La regex cherche les caractères tels qu'ils sont écrits et ne retourne ici qu'un seul film.

#### Q9 e

La regex est plus adaptée pour chercher une partie précise d'un titre, par exemple tous les titres qui contiennent `God`. L'index texte travaille surtout avec des mots complets.

### Q10

```javascript
db.movies.getIndexes()
```

La collection possède `_id_`, `genres_1`, `genres_1_imdb.rating_-1_year_1` et `title_text_plot_text`. L'index `_id_` n'a pas été créé par nous, car MongoDB le crée automatiquement.

```javascript
db.movies.dropIndex("title_text_plot_text")
db.movies.getIndexes()
```

Après la suppression, il reste `_id_`, `genres_1` et `genres_1_imdb.rating_-1_year_1`. Un index inutilisé prend de la place et doit être mis à jour pendant les insertions, les modifications et les suppressions. Il coûte donc des ressources sans accélérer les lectures.

## Partie 3  Agrégation analytique

Les cinq pipelines sont aussi regroupés dans `analyses.js`. Depuis le dossier `J2`, le fichier se lance avec cette commande dans PowerShell.

```powershell
cmd /c "docker exec -i mongo-ipssi mongosh -u admin -p ipssi2025 --authenticationDatabase admin --quiet mflix < analyses.js"
```

### Q11

```javascript
db.movies.aggregate([
  { $unwind: "$genres" },
  { $group: { _id: "$genres", total: { $sum: 1 } } },
  { $sort: { total: -1, _id: 1 } },
  { $limit: 5 }
])
```

Les cinq premiers genres sont `Drama` avec `13789` films, `Comedy` avec `7024`, `Romance` avec `3665`, `Crime` avec `2678` et `Thriller` avec `2658`.

### Q12

```javascript
db.movies.aggregate([
  { $match: { year: { $type: "int" } } },
  {
    $project: {
      decennie: {
        $subtract: ["$year", { $mod: ["$year", 10] }]
      }
    }
  },
  { $group: { _id: "$decennie", total: { $sum: 1 } } },
  { $sort: { total: -1, _id: -1 } },
  { $limit: 3 }
])
```

Le top 3 contient les années 2000 avec `7749` films, les années 2010 avec `5972` et les années 1990 avec `3773`.

### Q13

```javascript
db.movies.aggregate([
  {
    $match: {
      genres: "Drama",
      "imdb.rating": { $type: "number" }
    }
  },
  {
    $group: {
      _id: null,
      moyenne: { $avg: "$imdb.rating" },
      total: { $sum: 1 }
    }
  },
  {
    $project: {
      _id: 0,
      moyenne: { $round: ["$moyenne", 4] },
      total: 1
    }
  }
])
```

La note IMDB moyenne des films Drama est de `6.8305`. Le calcul utilise `13751` films avec une note numérique.

### Q14

```javascript
db.movies.aggregate([
  { $unwind: "$directors" },
  { $group: { _id: "$directors", total: { $sum: 1 } } },
  { $sort: { total: -1, _id: 1 } },
  { $limit: 3 }
])
```

Les trois premiers réalisateurs sont `Woody Allen` avec `40` films, `John Ford` avec `35` et `John Huston` avec `34`.

### Q15

```javascript
db.comments.aggregate([
  { $group: { _id: "$movie_id", total: { $sum: 1 } } },
  { $sort: { total: -1, _id: 1 } },
  { $limit: 5 },
  {
    $lookup: {
      from: "movies",
      localField: "_id",
      foreignField: "_id",
      as: "film"
    }
  },
  { $unwind: "$film" },
  {
    $project: {
      _id: 0,
      title: "$film.title",
      total: 1
    }
  }
])
```

Le résultat donne `The Taking of Pelham 1 2 3` avec `161` commentaires. Ensuite, `Ocean's Eleven`, `About a Boy`, `50 First Dates` et `Terminator Salvation` ont chacun `158` commentaires.

## Partie 4  Driver PyMongo

Le script complet se trouve dans `patterns.py`. Il utilise un seul `MongoClient` et regroupe les commentaires avant de parcourir les films.

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install "pymongo>=4.6"
python .\patterns.py
```

### Q16

Le script compare le compteur stocké au nombre réel pour les `15740` films qui portent le champ. Avant la correction, il trouve exactement `12244` compteurs incohérents.

### Q17

Le `bulk_write` avec des `UpdateOne` modifie `12244` documents. Une seconde vérification renvoie ensuite `0` compteur incohérent. À partir de cette correction, le compteur de `The Taking of Pelham 1 2 3` vaut bien `161` au lieu de `437`.

### Q18

Le script modifie les `10` films les plus commentés. La vérification sur `The Taking of Pelham 1 2 3` montre un tableau de `3` sous-documents. Chacun contient seulement `name`, `text` et `date`.

On ne stocke pas les `161` commentaires dans le film, car le document grossirait à chaque nouveau commentaire. Le Subset Pattern garde seulement les trois éléments utiles à l'affichage rapide et laisse la liste complète dans `comments`.

## Partie 5  Transaction ACID multi-documents

Ces commandes créent le replica set demandé et importent une copie des données.

```powershell
docker run -d --name mongo-rs -p 27018:27017 mongo:7.0 --replSet rs0
docker exec mongo-rs mongosh --port 27017 --eval "rs.initiate()"

docker cp movies.json mongo-rs:/tmp/movies.json
docker cp comments.json mongo-rs:/tmp/comments.json
docker exec mongo-rs mongoimport --db mflix --collection movies --drop --file /tmp/movies.json
docker exec mongo-rs mongoimport --db mflix --collection comments --drop --file /tmp/comments.json
```

Les imports donnent `23539` films et `50304` commentaires, sans échec.

### Q19

La transaction complète se trouve dans `transaction.js`. Depuis le dossier `J2`, elle se lance ainsi dans PowerShell.

```powershell
cmd /c "docker exec -i mongo-rs mongosh --quiet mflix < transaction.js"
```

Le test avec `abortTransaction()` utilise le film `The Land Beyond the Sunset`. Après l'erreur volontaire, le commentaire est toujours présent et le compteur reste à `2`. Rien n'a donc été appliqué.

Le second test utilise `commitTransaction()`. Le commentaire n'est plus présent et le compteur passe de `2` à `1`. Les deux modifications sont bien validées ensemble.

L'atomicité garantit que les deux opérations sont appliquées ensemble ou annulées. La cohérence conserve le lien entre la suppression et le compteur. L'isolation empêche les autres opérations de voir un état intermédiaire. La durabilité conserve le résultat après le commit.

## Partie 6  Réflexion

### R1

La Q2 trouve `9224` commentaires orphelins sur les `50304` commentaires de la Q1. Cela représente `18.34 %`. MongoDB ne vérifie pas la référence, donc cette responsabilité passe dans l'application.

Une première solution consiste à vérifier que le film existe avant d'ajouter un commentaire. Cela ajoute une lecture et laisse un petit risque si le film est supprimé juste après. Une seconde solution consiste à supprimer le film et ses commentaires dans une transaction. Cette solution est plus sûre, mais elle demande un replica set et ajoute de la complexité.

### R2

La Q15 montre que le film le plus commenté possède `161` commentaires. La taille moyenne mesurée d'un commentaire est de `282.99` octets. En embarquant les `161` commentaires complets, le document du film ferait environ `48474` octets, soit `47.34` Kio.

La limite de `16 Mo` n'est donc pas atteinte. Le vrai problème est que la liste peut grandir sans limite et qu'elle est modifiée souvent. La référence est donc plus adaptée. On peut quand même imbriquer une petite liste bornée et toujours lue avec le film, comme les `3` commentaires récents ajoutés dans la Q18.

### R3

L'égalité vient en premier, car elle réduit directement la recherche au genre Drama. Le tri vient ensuite pour lire les notes dans le bon ordre. L'intervalle sur l'année vient à la fin, car un intervalle empêche d'utiliser correctement les champs placés après lui pour le tri.

```javascript
const filtreR3 = {
  genres: "Drama",
  year: { $gte: 2000 }
}

db.movies.createIndex({
  genres: 1,
  "imdb.rating": -1,
  year: 1
})

db.movies.createIndex({
  genres: 1,
  year: 1,
  "imdb.rating": -1
})

db.movies.find(filtreR3)
  .sort({ "imdb.rating": -1 })
  .hint({ genres: 1, "imdb.rating": -1, year: 1 })
  .explain("executionStats")

db.movies.find(filtreR3)
  .sort({ "imdb.rating": -1 })
  .hint({ genres: 1, year: 1, "imdb.rating": -1 })
  .explain("executionStats")
```

Le bon index utilise `FETCH` et `IXSCAN`, sans `SORT`. Il examine `7834` clés et `7761` documents. Le mauvais index ajoute un stage `SORT`. Il examine `7761` clés et `7761` documents.

Le mauvais index examine `73` clés de moins et le même nombre de documents, mais il doit trier les `7761` résultats en mémoire. Sur la mesure effectuée, il prend `47 ms` contre `19 ms` pour le bon index. Il coûte donc `28 ms` de plus sur cette exécution.

```javascript
db.adminCommand({
  getParameter: 1,
  internalQueryMaxBlockingSortMemoryUsageBytes: 1
})
```

Le sujet parle de `32 Mo`, mais notre instance MongoDB 7.0 renvoie `104857600` octets, soit `100 Mo`. La documentation MongoDB 7 utilise aussi cette limite de `100 Mo`. Si elle est dépassée et que l'écriture sur disque est interdite, la requête échoue. [`allowDiskUse(true)`](https://www.mongodb.com/docs/manual/reference/method/cursor.allowDiskUse/) permet d'utiliser des fichiers temporaires pour terminer le tri.

### R4

Le Computed Pattern permet d'afficher directement le nombre de commentaires. Sans lui, il faudrait recompter les commentaires à chaque affichage pour les `14245` identifiants trouvés dans la Q3.

Le risque est la désynchronisation. La Q16 a trouvé `12244` compteurs faux parmi les `15740` films qui portent le champ, soit `77.79 %`. Ce pattern est acceptable si chaque écriture met aussi le compteur à jour et si une vérification régulière permet de corriger les écarts.
