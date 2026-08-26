import sys
import time
from datetime import datetime, timezone

from pymongo import MongoClient


host = sys.argv[1] if len(sys.argv) > 1 else "mongo2"
duration = float(sys.argv[2]) if len(sys.argv) > 2 else 30
address = host if ":" in host else f"{host}:27017"

client = MongoClient(
    f"mongodb://{address}/?directConnection=true",
    serverSelectionTimeoutMS=1000,
)

start = time.monotonic()
last_primary = None

while time.monotonic() - start < duration:
    elapsed = time.monotonic() - start

    try:
        primary = client.admin.command("hello").get("primary", "aucun")
    except Exception as error:
        primary = type(error).__name__

    if primary != last_primary:
        timestamp = datetime.now(timezone.utc).isoformat()
        print(f"{elapsed:.3f} s  {timestamp}  primary={primary}", flush=True)
        last_primary = primary

    time.sleep(0.3)
