#!/usr/bin/env bash

set -e

echo "1/5 - Demarrage des conteneurs"
docker compose -f docker-compose.shard.yml up -d

echo "Attente de 15 secondes"
sleep 15

echo "2/5 - Initialisation des Replica Sets"
docker exec cfg1 mongosh --quiet --eval 'rs.initiate({_id:"cfgRS",configsvr:true,members:[{_id:0,host:"cfg1:27017"}]})'
docker exec shardA mongosh --quiet --eval 'rs.initiate({_id:"shardA",members:[{_id:0,host:"shardA:27017"}]})'
docker exec shardB mongosh --quiet --eval 'rs.initiate({_id:"shardB",members:[{_id:0,host:"shardB:27017"}]})'

echo "Attente de 15 secondes"
sleep 15

echo "3/5 - Ajout des shards"
docker exec mongos mongosh --quiet --eval 'sh.addShard("shardA/shardA:27017"); sh.addShard("shardB/shardB:27017")'

echo "4/5 - Reduction de la taille des chunks a 1 Mo"
docker exec mongos mongosh --quiet config --eval 'db.settings.updateOne({_id:"chunksize"},{$set:{value:1}},{upsert:true})'

echo "5/5 - Etat du cluster"
docker exec mongos mongosh --quiet --eval 'sh.status()'
