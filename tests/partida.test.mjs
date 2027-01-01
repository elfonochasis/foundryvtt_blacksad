// Una partida simulada: el sistema real sobre una imitación de Foundry.
import test from "node:test";
import assert from "node:assert/strict";
import { cargar, director, jugador, leerPack, pulsar as pulsarBoton, simulador as sim } from "./simulador.mjs";

const B = await cargar();
const errores = [];
console.error = (...a) => errores.push(a);
const pulsar = (m, ...r) => pulsarBoton(B.prepararMensaje, m, ...r);
const iconicos = leerPack("iconicos");
const crear = (n, pack = iconicos, dueno = null) => { const a = new B.BSActor({ ...structuredClone(pack.find(x => x.name === n)), _id: undefined }); a.dueno = dueno; return a; };
const con = u => { game.user = u; game.userId = u.id; };
const v = (o = {}) => ({ rasgo: "", caracteristica: "intelecto", dificultad: 0, tension: 0, extra: 0, autos: 0, equipo: 0, intimidar: [], visibilidad: "public", ...o });
const ultimo = () => game.messages.contents.at(-1);
const T = m => m.getFlag("blacksad", "tirada");
async function tirar(actor, opciones, valores, dados) { sim.respuestas.push(valores); sim.dados.push(...dados); return B.abrirTirada(actor, opciones); }

test.beforeEach(() => { con(director); director.targets.clear(); jugador.targets.clear(); sim.dados = []; sim.respuestas = []; });
test.afterEach(() => { assert.deepEqual(errores.splice(0), []); assert.equal(sim.dados.length, 0, "sobran dados"); });

test("todos los documentos de los compendios validan", () => {
  for (const p of ["iconicos", "secundarios", "escenarios"]) for (const d of leerPack(p)) new B.BSActor({ ...d, _id: undefined });
  for (const p of ["rasgos", "hitos-complicaciones", "aspectos", "armas", "impulsos"]) for (const d of leerPack(p)) new B.BSItem({ ...d, _id: undefined });
});

test("puntuaciones derivadas de John Blacksad (118)", () => {
  const { system: s } = crear("John Blacksad");
  assert.deepEqual([s.iniciativa, s.defensa, s.aguante, s.resistencia.max, s.resistencia.value, s.proteccion], [7, 2, 6, 18, 18, 0]);
});

test("desafío: activar un aspecto, mover un rasgo y cerrar", async () => {
  const a = crear("John Blacksad", iconicos, jugador);
  con(jugador);
  const pistas = a.items.find(i => i.name === "Seguir pistas").id;
  const m = await tirar(a, { caracteristica: "intelecto" }, v({ rasgo: pistas }), [2, 2, 5, 1, 3, 3]);
  sim.respuestas.push({ nombre: "Detective", tipo: "Ocupación", sentido: "positivo" });
  sim.dados.push(4, 3, 2, 2, 4);
  await pulsar(m, "activar", {}, [0, 1, 3, 4, 5]);
  assert.equal(a.system.superacion, 5);
  assert.deepEqual(T(m).dados.map(d => d.valor), [4, 3, 5, 2, 2, 4]);
  await pulsar(m, "mejor");
  await pulsar(m, "cerrar");
  assert.equal(T(m).balance, 3);
  assert.match(m._source.content, /Sí, y además…/);
});

test("los dados repetidos y los de tensión no vuelven a tirarse", async () => {
  const a = crear("Weekly");
  const m = await tirar(a, { caracteristica: "reflejos" }, v({ caracteristica: "reflejos", tension: 1 }), [2, 2, 4, 5, 3, 1]);
  assert.deepEqual(T(m).dados.map(d => d.tipo), ["accion", "accion", "accion", "accion", "tension", "complementario"]);
  sim.respuestas.push({ nombre: "x", sentido: "positivo" }, { nombre: "x", sentido: "positivo" });
  sim.dados.push(4);
  await pulsar(m, "activar", {}, [0, 4]);
  await pulsar(m, "activar", {}, [0]);
  assert.equal(T(m).dados[0].valor, 4);
  assert.equal(T(m).dados[4].valor, 3);
});

test("la tensión cuesta un solo punto de Conciencia y otro de Superación (31, 34)", async () => {
  const a = crear("Weekly");
  const m = await tirar(a, { caracteristica: "reflejos" }, v({ caracteristica: "reflejos", tension: 2 }), [4, 4, 4, 4, 6, 1]);
  await pulsar(m, "cerrar");
  assert.deepEqual([a.system.conciencia, a.system.superacion], [6, 6]);
});

test("ataque a Ribs con Protección 1 (41-43)", async () => {
  const a = crear("John Blacksad"); const ribs = crear("Ribs");
  director.targets.add({ actor: ribs, name: "Ribs", document: { uuid: ribs.uuid } });
  const m = await tirar(a, { modo: "ataque" }, v({ defensa: "2", alcance: "inmediato" }), [4, 5, 6, 2, 3, 3]);
  await pulsar(m, "cerrar");
  assert.equal(T(m).dano, 3);
  sim.respuestas.push({ bruto: 3, proteccion: ribs.system.proteccion, dureza: false });
  await pulsar(m, "danar", { dano: "3" });
  assert.deepEqual([ribs.system.resistencia.value, ribs.system.salud], [16, 0]);
});

test("herida seria, «no es tan grave» y primeros auxilios (34, 45-46)", async () => {
  const a = crear("Brandon Chandler", iconicos, jugador);
  await a.recibirDano(12);
  assert.deepEqual([a.system.salud, a.system.resistencia.value, a.system.resistencia.max], [2, 3, 10]);
  const m = ultimo();
  con(jugador);
  await pulsar(m, "aliviar");
  assert.deepEqual([a.system.salud, a.system.superacion, a.system.resistencia.value], [1, 6, 3]);
  con(director);
  const medico = crear("Médico", leerPack("secundarios"));
  director.targets.add({ actor: a, name: a.name, document: { uuid: a.uuid } });
  const r = await tirar(medico, { modo: "auxilios" }, v({ caracteristica: undefined }), [4, 5, 5, 2, 2, 2]);
  await pulsar(r, "cerrar");
  assert.equal(a.system.salud, 0);
});

test("a 0 de Resistencia cae inconsciente y al sacar fuerzas se levanta", async () => {
  const a = crear("Alma Mayer");
  await a.update({ "system.resistencia.value": 0 });
  assert.ok(a.statuses.has("unconscious"));
  await a.sacarFuerzas();
  assert.deepEqual([a.system.resistencia.value, a.system.superacion, a.statuses.has("unconscious")], [8, 6, false]);
});

test("tentación superada y tentación perdida (32)", async () => {
  const a = crear("Weekly");
  let m = await tirar(a, { modo: "tentacion" }, v({ dificultad: 1 }), [4, 4, 4, 2, 2, 2]);
  await pulsar(m, "cerrar");
  assert.equal(a.system.superacion, 8);
  m = await tirar(a, { modo: "tentacion" }, v({ dificultad: 3 }), [4, 2, 2, 2, 2, 1]);
  await pulsar(m, "cerrar");
  assert.equal(a.system.conciencia, 6);
});

test("instinto: Karup falla y gana un punto (36)", async () => {
  const a = crear("Hans Karup");
  const m = await tirar(a, { modo: "instinto" }, v({ dificultad: 2 }), [4, 2, 2, 2, 2, 3]);
  await pulsar(m, "cerrar");
  assert.equal(a.system.instinto, 3);
});

test("redención desde 0: un punto seguro y otro por éxito, una vez por volumen (34)", async () => {
  const a = crear("Weekly");
  await a.update({ "system.conciencia": 0, "system.superacion": 0 });
  const m = await tirar(a, { modo: "redencion" }, v({ dificultad: 2 }), [4, 5, 5, 2, 2, 2]);
  await pulsar(m, "cerrar");
  assert.deepEqual([a.system.conciencia, a.system.superacion, a.system.redencionUsada], [2, 2, true]);
  await B.abrirTirada(a, { modo: "redencion" });
  assert.match(sim.avisos.at(-1), /una vez por volumen/);
});

test("el director activa una complicación: encajarla da Superación y repite los dados (39)", async () => {
  const a = crear("Brandon Chandler", iconicos, jugador);
  con(jugador);
  const m = await tirar(a, { caracteristica: "intelecto" }, v(), [4, 5, 6, 4, 2, 2]);
  con(director);
  sim.respuestas.push({ nombre: "A veces actúa sin pensar en el peligro", tipo: "Complicación", esExtra: false });
  await pulsar(m, "contra", {}, [0, 1]);
  const pregunta = ultimo();
  assert.ok(pregunta.getFlag("blacksad", "pregunta"));
  con(jugador);
  sim.dados.push(1, 2);
  await pulsar(pregunta, "encajar");
  assert.equal(a.system.superacion, 8);
  assert.equal(T(m).unoFalla, true);
  assert.deepEqual(T(m).dados.slice(0, 2).map(d => d.valor), [1, 2]);
});

test("un jugador no puede activar en contra en nombre de un personaje ajeno", async () => {
  const victima = crear("Weekly"); const ajeno = crear("Alma Mayer");
  const m = await tirar(victima, { caracteristica: "intelecto" }, v(), [4, 5, 6, 2, 2, 2]);
  con(jugador);
  await ChatMessage.create({ content: "", flags: { blacksad: { peticion: { mensaje: m.id, por: ajeno.uuid, aspecto: "x", dados: [0] } } } });
  assert.equal(ajeno.system.superacion, 7);
  assert.equal(T(m).dados[0].valor, 4);
});

test("intimidar: el oponente queda intimidado y lo paga en su siguiente acción (52-53)", async () => {
  const a = crear("John Blacksad"); const liebre = crear("Niño", leerPack("secundarios"));
  director.targets.add({ actor: liebre, name: "Liebre", document: { uuid: liebre.uuid } });
  const m = await tirar(a, { modo: "intimidacion" }, v({ intimidar: ["superior"] }), [4, 5, 5, 2, 2, 2]);
  await pulsar(m, "cerrar");
  director.targets.clear();
  sim.respuestas.push(v({ caracteristica: "voluntad" })); sim.dados.push(4, 2, 2, 2, 2, 2);
  await pulsar(m, "oponerse");
  const r = game.messages.contents.find(x => T(x)?.contra === m.id);
  await pulsar(r, "cerrar");
  assert.equal(T(r).resolucion.clave, "victoria");
  const asp = liebre.items.find(i => i.type === "aspecto");
  assert.equal(asp.system.dificultad, 2);
  director.targets.add({ actor: a, name: a.name, document: { uuid: a.uuid } });
  const c = await tirar(liebre, { caracteristica: "reflejos" }, v({ caracteristica: "reflejos", amedrentado: "on" }), [4, 4, 2, 2, 2, 2]);
  assert.equal(T(c).fallos.find(f => f.label === "Intimidado").n, 2);
  assert.equal(liebre.items.find(i => i.type === "aspecto"), undefined);
});

test("seducción: éxitos acumulados y Conciencia del seducido (50-51)", async () => {
  const j = crear("Jezabel Karup"); const k = crear("Weekly");
  director.targets.add({ actor: k, name: "Weekly", document: { uuid: k.uuid } });
  const m = await tirar(j, { modo: "seduccion" }, v(), [4, 4, 4, 2, 2, 2]);
  await pulsar(m, "cerrar");
  sim.respuestas.push(v({ caracteristica: "voluntad" })); sim.dados.push(2, 2, 2, 2, 1, 2);
  await pulsar(m, "oponerse");
  await pulsar(game.messages.contents.find(x => T(x)?.contra === m.id), "cerrar");
  assert.equal(j.system.seduccion[k.id].exitos, 1);
  assert.equal(k.system.conciencia, 6);
});

test("apoyo: los éxitos son dados que repite el compañero (25)", async () => {
  const c = crear("Agente Cougar"); const y = crear("Agente Coyote");
  const m = await tirar(c, { caracteristica: "fortaleza" }, v({ caracteristica: "fortaleza", apoyo: "on" }), [4, 4, 2, 2, 3, 3]);
  await pulsar(m, "cerrar");
  assert.equal(T(m).repeticionesDadas, 2);
  const r = await tirar(y, { caracteristica: "reflejos" }, v({ caracteristica: "reflejos", apoyoDe: m.id }), [1, 4, 5, 6, 3, 5]);
  assert.equal(T(m).apoyoUsado, true);
  sim.dados.push(3, 6);
  await pulsar(r, "apoyo", {}, [0, 4]);
  assert.equal(T(r).repeticiones, 0);
});

test("persecución: el perseguidor recorta distancia (48)", async () => {
  const a = crear("Agente Cougar"); const b = crear("Weekly");
  await game.settings.set("blacksad", "persecucion", { activa: true, distancia: 2, fin: null, perseguidor: a.uuid, perseguido: b.uuid });
  director.targets.add({ actor: b, name: "Weekly", document: { uuid: b.uuid } });
  const m = await tirar(a, { modo: "enfrentamiento", caracteristica: "reflejos", persecucion: { fase: "correr" } }, v({ caracteristica: "reflejos" }), [4, 4, 2, 2, 2, 2]);
  await pulsar(m, "cerrar");
  sim.respuestas.push(v({ caracteristica: "reflejos" })); sim.dados.push(4, 2, 2, 2, 2, 2);
  await pulsar(m, "oponerse");
  await pulsar(game.messages.contents.find(x => T(x)?.contra === m.id), "cerrar");
  assert.equal(game.settings.get("blacksad", "persecucion").distancia, 1);
});

test("acción prolongada: solo suman los éxitos (27)", async () => {
  await game.settings.set("blacksad", "prolongada", { activa: true, nombre: "Salir", meta: 5, exitos: 0, intentos: 0, limite: 0 });
  const a = crear("John Blacksad");
  for (const d of [[4, 4, 4, 2, 2, 2], [2, 2, 2, 2, 2, 1]]) await pulsar(await tirar(a, { caracteristica: "fortaleza" }, v({ caracteristica: "fortaleza", prolongada: "on" }), d), "cerrar");
  const p = game.settings.get("blacksad", "prolongada");
  assert.deepEqual([p.exitos, p.intentos], [3, 2]);
});

test("explosión: daño por cada fallo, y la mitad si empata (44)", async () => {
  const a = crear("Alma Mayer");
  const m = await tirar(a, { modo: "peligro" }, v({ peligro: "explosion.2", dificultad: 4 }), [4, 6, 2, 2, 4, 6]);
  assert.equal(T(m).caracteristica, "reflejos");
  await pulsar(m, "cerrar");
  assert.equal(T(m).dano, 10);
});

test("creación: faltan pasos y las puntuaciones iniciales salen solas (11-18)", async () => {
  const a = new B.BSActor({ name: "Nuevo", type: "personaje", system: { caracteristicas: { fortaleza: { value: 2 }, reflejos: { value: 3 }, voluntad: { value: 3 }, intelecto: { value: 4 } } } });
  assert.deepEqual(a.estadoCreacion.pasos.map(p => p.hecho), [false, true, false, false, false]);
  await a.terminarCreacion(1);
  assert.deepEqual([a.system.conciencia, a.system.superacion, a.system.instinto, a.system.resistencia.value], [6, 6, 3, 15]);
});

test("un daño aplicado no se repite sin avisar, y deshacerlo deja al herido como estaba", async () => {
  con(director);
  const a = crear("John Blacksad"); const ribs = crear("Ribs");
  director.targets.clear();
  director.targets.add({ actor: ribs, name: "Ribs", document: { uuid: ribs.uuid } });
  const m = await tirar(a, { modo: "ataque" }, v({ defensa: "2", alcance: "inmediato" }), [4, 5, 6, 2, 3, 3]);
  await pulsar(m, "cerrar");
  const antes = [ribs.system.resistencia.value, ribs.system.salud, ribs.system.heridas.length];
  assert.equal(B.danoAplicado(m), false);
  sim.respuestas.push({ bruto: 12, proteccion: 1, dureza: false });
  await pulsar(m, "danar", { dano: "12" });
  const tarjeta = ultimo();
  assert.equal(B.danoAplicado(m, ribs.uuid), true);
  assert.equal(ribs.system.heridas.length, 1);
  // Segundo clic: pregunta, y al decir que no, no hace nada.
  const r = ribs.system.resistencia.value;
  sim.respuestas.push(false);
  await pulsar(m, "danar", { dano: "12" });
  assert.equal(ribs.system.resistencia.value, r);
  await pulsar(tarjeta, "deshacer");
  assert.deepEqual([ribs.system.resistencia.value, ribs.system.salud, ribs.system.heridas.length], antes);
  assert.equal(tarjeta.getFlag("blacksad", "dano").deshecho, true);
  assert.equal(B.danoAplicado(m), false);
});

test("la tirada que pide el director se abre con su característica y su dificultad", async () => {
  con(director);
  const a = crear("John Blacksad", iconicos, jugador);
  const m = await B.nota(null, "Aguantar", "<p>…</p>", { flags: { pedida: { caracteristica: "voluntad", dificultad: 2, asunto: "Aguantar" } }, botones: [{ bs: "pedida", texto: "Tirar", para: "todos" }] });
  con(jugador); jugador.character = a;
  sim.respuestas.push(v({ caracteristica: "voluntad", dificultad: 2 }));
  await pulsar(m, "pedida");
  const t = T(ultimo());
  assert.equal(t.caracteristica, "voluntad");
  assert.equal(t.fallos.find(f => f.n === 2)?.n, 2);
  con(director);
});
