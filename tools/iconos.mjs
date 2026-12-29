// Genera assets/iconos/ a partir de game-icons.net (CC BY 3.0). Uso: node tools/iconos.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
const set = createRequire(import.meta.url)("@iconify-json/game-icons/icons.json");
const OUT = new URL("../assets/iconos/", import.meta.url).pathname;

// archivo -> glifo
const MAPA = {
  "rasgo-fortaleza": "biceps", "rasgo-reflejos": "sprint", "rasgo-voluntad": "eye-target", "rasgo-intelecto": "brain",
  hito: "photo-camera", complicacion: "broken-heart", "aspecto-positivo": "candle-light", "aspecto-negativo": "spiked-wall", posesion: "briefcase", impulso: "paw-print",
  "arma-punos": "fist", "arma-cuchillo": "switchblade", "arma-sable": "crossed-sabres", "arma-escopeta": "shotgun", "arma-revolver": "revolver", "arma-rifle": "winchester-rifle", "arma-rifle-caza": "rifle",
  "prot-chaqueta": "moncler-jacket", "prot-abrigo": "robe", "prot-muro": "brick-wall", "prot-plancha": "metal-plate",
  "imp-furia": "enrage", "imp-dureza": "muscle-up", "imp-escurridizo": "dodging", "imp-amenazador": "sharp-smile", "imp-embelesar": "lips", "imp-felino": "jump-across", "imp-corazonada": "sniffing-dog", "imp-impetu": "fast-forward-button",
  "act-personaje": "fedora", "act-secundario": "character", "act-escenario": "modern-city",
  "act-gato": "cat", "act-urraca": "raven", "act-felino": "feline", "act-canido": "wolf-head", "act-gallo": "rooster", "act-bisonte": "bison", "act-cierva": "deer", "act-osopolar": "polar-bear", "act-oso": "bear-head", "act-hipopotamo": "fedora", "act-gorila": "gorilla", "act-cocodrilo": "croc-jaws", "act-perro": "labrador-head", "act-comadreja": "badger", "act-toro": "bull",
  "sec-barman": "martini", "sec-militar-de-permiso": "barracks", "sec-camello": "camel-head", "sec-ama-de-casa": "cooking-pot", "sec-vendedor-ambulante": "suitcase", "sec-maton": "rhinoceros-horn", "sec-prostituta": "high-heel", "sec-camarera": "coffee-cup", "sec-sacerdote": "church", "sec-payaso": "clown", "sec-policia-de-uniforme": "police-badge", "sec-revisor": "ticket", "sec-taxista": "city-car", "sec-actor": "drama-masks", "sec-artista": "palette", "sec-nino-rico": "tennis-racket", "sec-rica-heredera": "pearl-necklace", "sec-boxeador": "boxing-glove", "sec-promotor": "cigar", "sec-medico": "stethoscope", "sec-enfermera": "syringe", "sec-empleado-de-motel": "key", "sec-detective": "magnifying-glass", "sec-activista": "megaphone", "sec-nino": "jumping-rope", "sec-abogado": "scales", "sec-preso": "handcuffed", "sec-periodista": "newspaper", "sec-capitan-de-barco": "ship-wheel", "sec-estibador": "cargo-crate", "sec-anciano": "smoking-pipe", "sec-ganster": "thompson-m1928", "sec-tramoyista": "theater-curtains", "sec-maitre": "bow-tie", "sec-musico": "saxophone", "sec-gandaya": "robber-hand", "sec-criminal": "robber", "sec-estudiante": "graduate-cap", "sec-bombero": "fire-axe",
  "esc-bar": "beer-stein", "esc-barrio-humilde": "family-house", "esc-barrio-residencial": "house", "esc-burdel": "lipstick", "esc-cafeteria": "coffee-cup", "esc-cementerio": "graveyard", "esc-circo": "carnival-mask", "esc-comisaria": "police-badge", "esc-estacion-de-tren": "steam-locomotive", "esc-estudios-de-cine": "clapperboard", "esc-galeria-de-arte": "mona-lisa", "esc-gimnasio": "boxing-ring", "esc-hospital": "hospital", "esc-motel": "bed", "esc-oficina-de-detective": "desk", "esc-parque": "park-bench", "esc-penitenciaria": "prisoner", "esc-periodico": "newspaper", "esc-puerto": "harbor-dock", "esc-residencia": "rocking-chair", "esc-restaurante": "meal", "esc-teatro": "theater-curtains", "esc-sala-de-baile": "ballerina-shoes", "esc-sala-de-billar": "pool-triangle", "esc-trastienda": "poker-hand", "esc-universidad": "graduate-cap",
  "esc-parque-de-bomberos-de-la-ciudad": "fire-extinguisher", "esc-aeropuerto-moisant-field": "commercial-airplane", "esc-circo-sunflower": "sunflower", "esc-club-cypher": "guitar", "esc-estacion-de-autobuses-greyhound": "bus", "esc-fundacion-gotfield": "acoustic-megaphone", "esc-hopper-s-art-gallery": "palette", "esc-hotel-happy-dwelling": "bed-lamp", "esc-la-iguana": "pool-triangle", "esc-new-orleans-jazz-n-fun": "old-microphone", "esc-oldsmill-aircraft-industries": "bomber", "esc-oldsmill-sport-club": "tennis-court", "esc-penitenciaria-estatal-de-luisiana": "guarded-tower", "esc-puerto-de-nueva-york": "cargo-ship", "esc-statoc-tower": "modern-city", "esc-the-line": "factory", "esc-wild-note": "trumpet"
};
const faltan = Object.entries(MAPA).filter(([, g]) => !set.icons[g]);
if (faltan.length) { console.error("Glifos inexistentes:", faltan.map(f => f.join("→")).join(", ")); process.exit(1); }
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
for (const [archivo, glifo] of Object.entries(MAPA)) {
  // Los personajes y lugares son viñetas entintadas (blanco sobre negro); los objetos, tinta sobre papel.
  const negativo = /^(act|sec|esc)-/.test(archivo);
  const [fondo, tinta] = negativo ? ["#1c1c1d", "#ecebe7"] : ["#e6e5e1", "#1c1c1d"];
  const cuerpo = set.icons[glifo].body.replaceAll("currentColor", tinta);
  fs.writeFileSync(`${OUT}${archivo}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512"><path fill="${fondo}" d="M9 5 505 9 501 506 6 502z"/><path fill="none" stroke="#1c1c1d" stroke-width="14" d="M9 7 505 11 500 505 8 501z"/><g transform="translate(77 77) scale(.7)">${cuerpo}</g></svg>\n`);
}
console.log(`${Object.keys(MAPA).length} iconos`);
