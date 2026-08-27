db = db.getSiblingDB("citibike")

print("Q11 - Plage temporelle")
printjson(db.trips.aggregate([
  {
    $group: {
      _id: null,
      debut: { $min: "$start time" },
      fin: { $max: "$stop time" }
    }
  },
  { $project: { _id: 0, debut: 1, fin: 1 } }
]).toArray())

print("Q12 - Top 5 des stations de départ")
printjson(db.trips.aggregate([
  { $group: { _id: "$start station name", trajets: { $sum: 1 } } },
  { $sort: { trajets: -1, _id: 1 } },
  { $limit: 5 }
]).toArray())

print("Q13 - Répartition par type d'abonnement")
printjson(db.trips.aggregate([
  {
    $group: {
      _id: "$usertype",
      trajets: { $sum: 1 },
      dureeMoyenne: { $avg: "$tripduration" }
    }
  },
  { $sort: { _id: 1 } }
]).toArray())

print("Q14 - Trajets par jour")
printjson(db.trips.aggregate([
  {
    $group: {
      _id: { $dateTrunc: { date: "$start time", unit: "day" } },
      trajets: { $sum: 1 }
    }
  },
  { $sort: { _id: 1 } }
]).toArray())

print("Q15 - Top 5 des heures de départ")
printjson(db.trips.aggregate([
  { $group: { _id: { $hour: "$start time" }, trajets: { $sum: 1 } } },
  { $sort: { trajets: -1, _id: 1 } },
  { $limit: 5 }
]).toArray())

print("Q16 - Distribution des durées")
printjson(db.trips.aggregate([
  {
    $bucket: {
      groupBy: "$tripduration",
      boundaries: [0, 300, 600, 1800, 3600, 1000000],
      default: "hors_limites",
      output: { trajets: { $sum: 1 } }
    }
  }
]).toArray())

print("Q17 - Boucles")
printjson(db.trips.aggregate([
  {
    $match: {
      $expr: { $eq: ["$start station id", "$end station id"] }
    }
  },
  { $count: "trajets" }
]).toArray())

print("Q18 - Types de birth year croisés avec usertype")
printjson(db.trips.aggregate([
  {
    $group: {
      _id: {
        type: { $type: "$birth year" },
        usertype: "$usertype"
      },
      trajets: { $sum: 1 }
    }
  },
  { $sort: { "_id.type": 1, "_id.usertype": 1 } }
]).toArray())

print("Q19 - Âges des années de naissance numériques")
printjson(db.trips.aggregate([
  { $match: { "birth year": { $type: "int" } } },
  {
    $group: {
      _id: null,
      ageMoyen: { $avg: { $subtract: [2016, "$birth year"] } },
      effectif: { $sum: 1 },
      ageMaximum: { $max: { $subtract: [2016, "$birth year"] } }
    }
  },
  { $project: { _id: 0, ageMoyen: 1, effectif: 1, ageMaximum: 1 } }
]).toArray())

print("Q20 - Trajets de plus de 3 heures et de plus de 24 heures")
printjson({
  plusDe3Heures: db.trips.countDocuments({ tripduration: { $gt: 10800 } }),
  plusDe24Heures: db.trips.countDocuments({ tripduration: { $gt: 86400 } })
})

print("Q20 - Trois trajets les plus longs")
printjson(db.trips.find(
  {},
  { _id: 0, tripduration: 1, usertype: 1 }
).sort({ tripduration: -1 }).limit(3).toArray())

print("Q21 - Durées moyennes sans les trajets de plus de 3 heures")
printjson(db.trips.aggregate([
  { $match: { tripduration: { $lte: 10800 } } },
  {
    $group: {
      _id: "$usertype",
      trajets: { $sum: 1 },
      dureeMoyenne: { $avg: "$tripduration" }
    }
  },
  { $sort: { _id: 1 } }
]).toArray())

print("Q21 - Nombre de trajets exclus")
printjson({
  exclus: db.trips.countDocuments({ tripduration: { $gt: 10800 } }),
  total: db.trips.countDocuments({})
})

const pipelineQ22A = [
  { $match: { usertype: "Subscriber" } },
  { $group: { _id: "$start station id", n: { $sum: 1 } } }
]

const pipelineQ22B = [
  {
    $group: {
      _id: { s: "$start station id", u: "$usertype" },
      n: { $sum: 1 }
    }
  },
  { $match: { "_id.u": "Subscriber" } }
]

function resumeExplain(explain) {
  const etapeCurseur = explain.stages.find(etape => etape.$cursor)
  const statistiques = etapeCurseur.$cursor.executionStats
  const derniereEtape = explain.stages[explain.stages.length - 1]

  return {
    stages: explain.stages.map(etape => Object.keys(etape)[0]),
    stageCurseur: statistiques.executionStages.stage,
    documentsCurseur: statistiques.nReturned,
    totalDocsExamined: statistiques.totalDocsExamined,
    resultatFinal: derniereEtape.nReturned
  }
}

print("Q22 - Pipeline A")
printjson(resumeExplain(
  db.trips.explain("executionStats").aggregate(pipelineQ22A)
))

print("Q22 - Pipeline B")
printjson(resumeExplain(
  db.trips.explain("executionStats").aggregate(pipelineQ22B)
))

const pipelineQ23 = [
  { $group: { _id: "$start station id", n: { $sum: 1 } } },
  { $match: { n: { $gt: 50 } } }
]

print("Q23 - Match sur une valeur calculée")
printjson(resumeExplain(
  db.trips.explain("executionStats").aggregate(pipelineQ23)
))
print("Q23 - Nombre de stations dépassant 50 départs")
print(db.trips.aggregate(pipelineQ23).itcount())

db.stations.drop()

print("Q24 - Création de la collection stations")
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

print("Q24 - Nombre de stations")
print(db.stations.countDocuments({}))
print("Q24 - Trois premières stations par nombre de départs")
printjson(db.stations.find(
  {},
  { _id: 1, nom: 1, departs: 1 }
).sort({ departs: -1, _id: 1 }).limit(3).toArray())

print("Q26 - Top 5 des stations d'arrivée")
printjson(db.trips.aggregate([
  { $group: { _id: "$end station id", arrivees: { $sum: 1 } } },
  { $sort: { arrivees: -1, _id: 1 } },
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
      _id: 1,
      nom: { $first: "$station.nom" },
      arrivees: 1
    }
  }
]).toArray())
