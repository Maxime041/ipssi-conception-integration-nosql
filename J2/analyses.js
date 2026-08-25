print("Q11")
db.movies.aggregate([
  { $unwind: "$genres" },
  { $group: { _id: "$genres", total: { $sum: 1 } } },
  { $sort: { total: -1, _id: 1 } },
  { $limit: 5 }
]).forEach(printjson)

print("Q12")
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
]).forEach(printjson)

print("Q13")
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
]).forEach(printjson)

print("Q14")
db.movies.aggregate([
  { $unwind: "$directors" },
  { $group: { _id: "$directors", total: { $sum: 1 } } },
  { $sort: { total: -1, _id: 1 } },
  { $limit: 3 }
]).forEach(printjson)

print("Q15")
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
]).forEach(printjson)
