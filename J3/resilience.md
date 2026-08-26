# Résilience de l'application

Les lignes suivantes proviennent de plusieurs expériences. Dans chaque expérience, les heures sont proches parce que le script effectue volontairement une écriture par seconde.

## Erreur de connexion depuis Windows

```text
pymongo.errors.ServerSelectionTimeoutError: mongo2:27017: [Errno 11001] getaddrinfo failed (configured timeouts: socketTimeoutMS: 20000.0ms, connectTimeoutMS: 20000.0ms), mongo1:27017: [Errno 11001] getaddrinfo failed (configured timeouts: socketTimeoutMS: 20000.0ms, connectTimeoutMS: 20000.0ms), mongo3:27017: [Errno 11001] getaddrinfo failed (configured timeouts: socketTimeoutMS: 20000.0ms, connectTimeoutMS: 20000.0ms), Timeout: 5.0s, Topology Description: <TopologyDescription id: 6a8eedad40558882d82b8768, topology_type: ReplicaSetNoPrimary, servers: [<ServerDescription ('mongo1', 27017) server_type: Unknown, rtt: None, error=AutoReconnect('mongo1:27017: [Errno 11001] getaddrinfo failed (configured timeouts: socketTimeoutMS: 20000.0ms, connectTimeoutMS: 20000.0ms)')>, <ServerDescription ('mongo2', 27017) server_type: Unknown, rtt: None, error=AutoReconnect('mongo2:27017: [Errno 11001] getaddrinfo failed (configured timeouts: socketTimeoutMS: 20000.0ms, connectTimeoutMS: 20000.0ms)')>, <ServerDescription ('mongo3', 27017) server_type: Unknown, rtt: None, error=AutoReconnect('mongo3:27017: [Errno 11001] getaddrinfo failed (configured timeouts: socketTimeoutMS: 20000.0ms, connectTimeoutMS: 20000.0ms)')>]>
```

Le driver a essayé les noms `mongo1`, `mongo2` et `mongo3` annoncés par le Replica Set. Ces noms ne sont pas résolus depuis Windows.

## Cinq premières écritures

```text
2026-08-26T16:39:13.872907+02:00 OK number=1 primary=('mongo1', 27017) id=6a8efa9193fbab6aa6d80786 duration=0.016s
2026-08-26T16:39:14.874644+02:00 OK number=2 primary=('mongo1', 27017) id=6a8efa9293fbab6aa6d80787 duration=0.001s
2026-08-26T16:39:15.876765+02:00 OK number=3 primary=('mongo1', 27017) id=6a8efa9393fbab6aa6d80788 duration=0.002s
2026-08-26T16:39:16.878126+02:00 OK number=4 primary=('mongo1', 27017) id=6a8efa9493fbab6aa6d80789 duration=0.001s
2026-08-26T16:39:17.880197+02:00 OK number=5 primary=('mongo1', 27017) id=6a8efa9593fbab6aa6d8078a duration=0.002s
```

Le PRIMARY vu par l'application est `mongo1`.

## Panne brutale pendant les écritures

```text
run=20260826T143931834106Z
topology=ReplicaSetNoPrimary
2026-08-26T16:39:31.843082+02:00 OK number=1 primary=('mongo1', 27017) id=6a8efaa34558e19d2f92c217 duration=0.009s
2026-08-26T16:39:32.844789+02:00 OK number=2 primary=('mongo1', 27017) id=6a8efaa44558e19d2f92c218 duration=0.001s
2026-08-26T16:39:33.846248+02:00 OK number=3 primary=('mongo1', 27017) id=6a8efaa54558e19d2f92c219 duration=0.001s
2026-08-26T16:39:34.847743+02:00 OK number=4 primary=('mongo1', 27017) id=6a8efaa64558e19d2f92c21a duration=0.001s
2026-08-26T16:39:35.849140+02:00 OK number=5 primary=('mongo1', 27017) id=6a8efaa74558e19d2f92c21b duration=0.001s
2026-08-26T16:39:36.850717+02:00 OK number=6 primary=('mongo1', 27017) id=6a8efaa84558e19d2f92c21c duration=0.001s
2026-08-26T16:39:37.850660+02:00 OK number=7 primary=('mongo1', 27017) id=6a8efaa94558e19d2f92c21d duration=0.002s
2026-08-26T16:39:38.852173+02:00 OK number=8 primary=('mongo1', 27017) id=6a8efaaa4558e19d2f92c21e duration=0.001s
2026-08-26T16:39:39.855270+02:00 OK number=9 primary=('mongo1', 27017) id=6a8efaab4558e19d2f92c21f duration=0.003s
2026-08-26T16:39:40.856815+02:00 OK number=10 primary=('mongo1', 27017) id=6a8efaac4558e19d2f92c220 duration=0.001s
2026-08-26T16:39:41.858471+02:00 OK number=11 primary=('mongo1', 27017) id=6a8efaad4558e19d2f92c221 duration=0.001s
2026-08-26T16:39:42.859795+02:00 OK number=12 primary=('mongo1', 27017) id=6a8efaae4558e19d2f92c222 duration=0.001s
2026-08-26T16:39:43.861082+02:00 OK number=13 primary=('mongo1', 27017) id=6a8efaaf4558e19d2f92c223 duration=0.001s
2026-08-26T16:39:44.862473+02:00 OK number=14 primary=('mongo1', 27017) id=6a8efab04558e19d2f92c224 duration=0.001s
2026-08-26T16:39:45.863841+02:00 OK number=15 primary=('mongo1', 27017) id=6a8efab14558e19d2f92c225 duration=0.001s
2026-08-26T16:39:46.865424+02:00 OK number=16 primary=('mongo1', 27017) id=6a8efab24558e19d2f92c226 duration=0.001s
2026-08-26T16:39:47.867400+02:00 OK number=17 primary=('mongo1', 27017) id=6a8efab34558e19d2f92c227 duration=0.002s
2026-08-26T16:39:48.868999+02:00 OK number=18 primary=('mongo1', 27017) id=6a8efab44558e19d2f92c228 duration=0.001s
2026-08-26T16:39:49.870642+02:00 OK number=19 primary=('mongo1', 27017) id=6a8efab54558e19d2f92c229 duration=0.001s
2026-08-26T16:39:50.872673+02:00 OK number=20 primary=('mongo1', 27017) id=6a8efab64558e19d2f92c22a duration=0.002s
2026-08-26T16:39:51.874398+02:00 OK number=21 primary=('mongo1', 27017) id=6a8efab74558e19d2f92c22b duration=0.001s
2026-08-26T16:39:58.125065+02:00 ERROR number=22 type=ServerSelectionTimeoutError code=None duration=5.250s message=No primary available for writes
2026-08-26T16:40:04.130893+02:00 ERROR number=23 type=ServerSelectionTimeoutError code=None duration=5.005s message=No primary available for writes
2026-08-26T16:40:10.487175+02:00 ERROR number=24 type=ServerSelectionTimeoutError code=None duration=5.358s message=No primary available for writes
2026-08-26T16:40:12.514938+02:00 OK number=25 primary=('mongo3', 27017) id=6a8efacb4558e19d2f92c22f duration=1.027s
SUMMARY successes=22 failures=3 count_documents=22
```

Trois écritures ont échoué. Entre la dernière écriture terminée sur `mongo1` et la première écriture terminée sur `mongo3`, l'application est restée sans confirmation pendant environ 20,64 secondes. Le driver s'est reconnecté seul et a détecté le changement de PRIMARY à l'écriture numéro 25.

## Comparaison de retryWrites

Avec une panne brutale, les deux essais donnent `24` réussites et `1` échec. L'écart est nul, car aucun PRIMARY n'est disponible pendant la bascule.

Avec `rs.stepDown(20)`, l'essai rapproché donne `5000` réussites et `0` échec avec `retryWrites=true`. Avec `retryWrites=false`, il donne `4999` réussites et `1` échec. L'erreur est `WriteError`, code `189`, avec le message `Not primary while writing to census.heartbeat`.

## Décompte final

Le premier scénario donne `22` réussites pour `22` documents. L'écart est `0`.

Le scénario avec `w: "majority"` donne aussi `24` réussites pour `24` documents. L'écart reste `0` et les écritures confirmées sont présentes sur une majorité de nœuds.
