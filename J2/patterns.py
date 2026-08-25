from pymongo import DESCENDING, MongoClient, UpdateOne


client = MongoClient(
    "mongodb://admin:ipssi2025@localhost:27017/?authSource=admin"
)
db = client["mflix"]
movies = db["movies"]
comments = db["comments"]


def get_comment_counts():
    pipeline = [
        {"$group": {"_id": "$movie_id", "total": {"$sum": 1}}}
    ]
    return {
        result["_id"]: result["total"]
        for result in comments.aggregate(pipeline)
    }


def count_inconsistent(comment_counts):
    total = 0
    films = movies.find(
        {"num_mflix_comments": {"$exists": True}},
        {"num_mflix_comments": 1}
    )

    for film in films:
        real_count = comment_counts.get(film["_id"], 0)
        if film["num_mflix_comments"] != real_count:
            total += 1

    return total


def reconcile_counters(comment_counts):
    updates = []
    films = movies.find(
        {"num_mflix_comments": {"$exists": True}},
        {"num_mflix_comments": 1}
    )

    for film in films:
        real_count = comment_counts.get(film["_id"], 0)
        if film["num_mflix_comments"] != real_count:
            updates.append(
                UpdateOne(
                    {"_id": film["_id"]},
                    {"$set": {"num_mflix_comments": real_count}}
                )
            )

    if not updates:
        return 0

    result = movies.bulk_write(updates, ordered=False)
    return result.modified_count


def add_recent_comments():
    top_movies = list(comments.aggregate([
        {"$group": {"_id": "$movie_id", "total": {"$sum": 1}}},
        {"$sort": {"total": -1, "_id": 1}},
        {"$limit": 10}
    ]))

    updates = []
    for item in top_movies:
        recent_comments = list(
            comments.find(
                {"movie_id": item["_id"]},
                {"_id": 0, "name": 1, "text": 1, "date": 1}
            )
            .sort("date", DESCENDING)
            .limit(3)
        )

        updates.append(
            UpdateOne(
                {"_id": item["_id"]},
                {"$set": {"recent_comments": recent_comments}}
            )
        )

    result = movies.bulk_write(updates, ordered=False)
    first_film = movies.find_one(
        {"_id": top_movies[0]["_id"]},
        {"title": 1, "recent_comments": 1}
    )
    return result.modified_count, first_film


comment_counts = get_comment_counts()

before = count_inconsistent(comment_counts)
print(f"Q16 - Compteurs incohérents avant correction : {before}")

modified = reconcile_counters(comment_counts)
print(f"Q17 - Documents modifiés : {modified}")

after = count_inconsistent(comment_counts)
print(f"Q17 - Compteurs incohérents après correction : {after}")

subset_modified, checked_film = add_recent_comments()
print(f"Q18 - Films modifiés : {subset_modified}")
print(f"Q18 - Film vérifié : {checked_film['title']}")
print(
    "Q18 - Nombre de commentaires embarqués : "
    f"{len(checked_film['recent_comments'])}"
)

client.close()
