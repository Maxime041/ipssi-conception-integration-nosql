const sourceDb = db.getSiblingDB("mflix")

const target = sourceDb.comments.aggregate([
  {
    $lookup: {
      from: "movies",
      localField: "movie_id",
      foreignField: "_id",
      as: "film"
    }
  },
  { $unwind: "$film" },
  { $match: { "film.num_mflix_comments": { $gt: 0 } } },
  { $sort: { _id: 1 } },
  { $limit: 1 },
  {
    $project: {
      _id: 0,
      commentId: "$_id",
      movieId: "$movie_id",
      title: "$film.title"
    }
  }
]).next()

const initialCounter = sourceDb.movies.findOne(
  { _id: target.movieId },
  { num_mflix_comments: 1 }
).num_mflix_comments

const session = db.getMongo().startSession()
const transactionDb = session.getDatabase("mflix")
const transactionComments = transactionDb.comments
const transactionMovies = transactionDb.movies

session.startTransaction()
try {
  transactionComments.deleteOne({ _id: target.commentId })
  throw new Error("Erreur volontaire pour tester l'annulation")
} catch (error) {
  session.abortTransaction()
}

const afterAbortComment = sourceDb.comments.countDocuments({
  _id: target.commentId
})
const afterAbortCounter = sourceDb.movies.findOne(
  { _id: target.movieId },
  { num_mflix_comments: 1 }
).num_mflix_comments

print("TEST_ABORT=" + JSON.stringify({
  title: target.title,
  commentPresent: afterAbortComment,
  counterBefore: initialCounter,
  counterAfter: afterAbortCounter
}))

session.startTransaction()
try {
  transactionComments.deleteOne({ _id: target.commentId })
  transactionMovies.updateOne(
    { _id: target.movieId },
    { $inc: { num_mflix_comments: -1 } }
  )
  session.commitTransaction()
} catch (error) {
  session.abortTransaction()
  throw error
}

const afterCommitComment = sourceDb.comments.countDocuments({
  _id: target.commentId
})
const afterCommitCounter = sourceDb.movies.findOne(
  { _id: target.movieId },
  { num_mflix_comments: 1 }
).num_mflix_comments

print("TEST_COMMIT=" + JSON.stringify({
  title: target.title,
  commentPresent: afterCommitComment,
  counterBefore: initialCounter,
  counterAfter: afterCommitCounter
}))

session.endSession()
