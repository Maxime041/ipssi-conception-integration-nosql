# Mesures de failover

| Scénario | Commande | Délai mesuré | Nœud élu | Écritures perdues |
| --- | --- | ---: | --- | --- |
| Arrêt propre | `docker stop mongo1` | 0,268 s | mongo2 | Aucune observée |
| Panne brutale | `docker kill mongo1` | 10,397 s | mongo3 | Aucune observée |
| Retour du nœud | `docker start mongo1` | 12,043 s | mongo1 | Aucune observée |

L'arrêt propre est presque immédiat, car MongoDB a le temps de prévenir les autres membres. La panne brutale dépend du délai de détection et dépasse légèrement 10 secondes sur cette mesure. Ces délais restent très inférieurs aux 43 minutes d'indisponibilité mensuelle autorisées par un SLA de 99,9 %, mais ils s'ajoutent à chaque panne.

