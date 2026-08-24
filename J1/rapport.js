print("Rapport sur les restaurants de New York");
print("");

const total = db.restaurants.countDocuments({});
print("Nombre total de restaurants");
print(total);
print("");

const cuisines = db.restaurants.distinct("cuisine");
const nombresParCuisine = [];

for (const cuisine of cuisines) {
  const nombre = db.restaurants.countDocuments({ cuisine: cuisine });
  void nombresParCuisine.push({ cuisine: cuisine, nombre: nombre });
}

void nombresParCuisine.sort((a, b) => b.nombre - a.nombre);

print("Top 5 des cuisines");
for (let i = 0; i < 5; i++) {
  print((i + 1) + ". " + nombresParCuisine[i].cuisine + " " + nombresParCuisine[i].nombre);
}
print("");

const arrondissements = db.restaurants.distinct("borough");
void arrondissements.sort();

print("Nombre de restaurants par arrondissement");
for (const arrondissement of arrondissements) {
  const nombre = db.restaurants.countDocuments({ borough: arrondissement });
  print(arrondissement + " " + nombre);
}
