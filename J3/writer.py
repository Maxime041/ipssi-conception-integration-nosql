import sys
import time
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

from pymongo import MongoClient
from pymongo.write_concern import WriteConcern


paris_timezone = ZoneInfo("Europe/Paris")
uri = sys.argv[1]
attempts = int(sys.argv[2]) if len(sys.argv) > 2 else 30
interval = float(sys.argv[3]) if len(sys.argv) > 3 else 1
write_concern = sys.argv[4] if len(sys.argv) > 4 else "1"
log_every = int(sys.argv[5]) if len(sys.argv) > 5 else 1

client = MongoClient(uri, serverSelectionTimeoutMS=5000)

if write_concern == "majority":
    concern = WriteConcern(w="majority")
else:
    concern = WriteConcern(w=int(write_concern))

collection = client.census.heartbeat.with_options(write_concern=concern)
run_id = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
successes = 0
failures = 0

print(f"run={run_id}", flush=True)
print(f"topology={client.topology_description.topology_type_name}", flush=True)

for number in range(1, attempts + 1):
    started_at = datetime.now(paris_timezone)
    started = time.monotonic()

    try:
        result = collection.insert_one(
            {
                "run": run_id,
                "number": number,
                "created_at": started_at,
            }
        )
        duration = time.monotonic() - started
        finished_at = datetime.now(paris_timezone)
        successes += 1
        if number == 1 or number % log_every == 0:
            print(
                f"{finished_at.isoformat()} OK number={number} "
                f"primary={client.primary} id={result.inserted_id} "
                f"duration={duration:.3f}s",
                flush=True,
            )
    except Exception as error:
        duration = time.monotonic() - started
        finished_at = datetime.now(paris_timezone)
        failures += 1
        code = getattr(error, "code", None)
        print(
            f"{finished_at.isoformat()} ERROR number={number} "
            f"type={type(error).__name__} code={code} "
            f"duration={duration:.3f}s message={error}",
            flush=True,
        )

    time.sleep(interval)

try:
    count = collection.count_documents({"run": run_id})
except Exception:
    count = "indisponible"
print(
    f"SUMMARY successes={successes} failures={failures} "
    f"count_documents={count}",
    flush=True,
)
