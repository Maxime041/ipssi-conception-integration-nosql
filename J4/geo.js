db = db.getSiblingDB("citibike")

const timesSquare = {
  type: "Point",
  coordinates: [-73.9855, 40.7580]
}

db.trips.createIndex({ "start station location": "2dsphere" })

const trajets500m = db.trips.find({
  "start station location": {
    $near: {
      $geometry: timesSquare,
      $maxDistance: 500
    }
  }
}, {
  _id: 0,
  "start station name": 1
}).toArray()

print("Q28 - Nombre de trajets à moins de 500 mètres")
print(trajets500m.length)
print("Q28 - Cinq premiers noms de station")
printjson(trajets500m.slice(0, 5))

function compterDansRayon(kilometres) {
  return db.trips.countDocuments({
    "start station location": {
      $geoWithin: {
        $centerSphere: [
          timesSquare.coordinates,
          kilometres / 6378.1
        ]
      }
    }
  })
}

print("Q29 - Comptage avec geoWithin")
printjson({
  moinsDe500m: compterDansRayon(0.5),
  moinsDe1000m: compterDansRayon(1)
})

db.stations.createIndex({ position: "2dsphere" })

const stationsProches = db.stations.aggregate([
  {
    $geoNear: {
      near: timesSquare,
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
  },
  { $sort: { distance: 1 } }
]).toArray()

print("Q30 - Stations à moins de 1 kilomètre")
print(stationsProches.length)
printjson(stationsProches)
