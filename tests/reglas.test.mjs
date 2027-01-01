import "./i18n-simulado.mjs";
// Los ejemplos resueltos del manual, como pruebas. n = acción (negro), b = complementario, r = tensión.
import test from "node:test";
import assert from "node:assert/strict";
import * as R from "../module/reglas.mjs";

const TIPO = { n: "accion", b: "complementario", r: "tension" };
const D = s => s.split(" ").map(x => ({ tipo: TIPO[x[0]], valor: Number(x[1]), mov: Number(x.slice(2) || 0) }));
const balance = (s, o = {}) => R.evaluar({ dados: D(s), ...o }).balance;

test("reserva de dados (22)", () => {
  assert.deepEqual(R.componerReserva(3), { accion: 3, tension: 0, complementario: 3 });
  assert.deepEqual(R.componerReserva(4, 1), { accion: 4, tension: 1, complementario: 1 });
  assert.deepEqual(R.componerReserva(5, 3), { accion: 5, tension: 3, complementario: 0 });
});

test("el fallo de un complementario anula el éxito de acción (22)", () => assert.equal(balance("n3 n2 n5 b1 b3 b3"), 0));

test("mentir a la asistenta: tres éxitos con el rasgo, uno ella (25)", () => {
  assert.equal(balance("n1 n3+1 n6 b4 b4 b6"), 3);
  assert.equal(balance("n4 b2 b2 b3 b4 b5"), 1);
});

test("Cougar sujeta a Litvak (26)", () => {
  assert.equal(balance("n4 n5 n5 n2 b1 b5"), 2);
  assert.equal(balance("n4 n5 n5 n3+1 b5+1 b6"), 6);
});

test("acción prolongada a dificultad 2 (27)", () => {
  assert.equal(balance("n1 n4 n5 b4 b6 b6", { fallos: 2 }), 2);
  assert.equal(balance("n5 n6 n6 b1 b2 b6", { fallos: 2 }), 1);
  assert.equal(balance("n1 n4 n5 b1 b6 b6", { fallos: 2 }), 1);
});

test("Liebber no escapa de la explosión: un fallo (44)", () => assert.equal(balance("n4 n6 b2 b2 b4 b6", { fallos: 4 }), -1));

test("un fallo anula un éxito doble de tensión, y el sobrante favorece al rival (53)", () => {
  assert.equal(balance("n2 r6 r1 r1 b3 b3"), -1);
  assert.equal(R.resultadoEnfrentamiento(1 - -1).clave, "victoria");
});

test("orden de cancelación: acción alta, acción baja, tensión, complementario (21-23)", () => {
  const r = R.evaluar({ dados: D("n4 n6 r5 b6"), fallos: 3 });
  assert.deepEqual(r.dados.map(d => d.cancelado), [true, true, true, false]);
  assert.equal(R.evaluar({ dados: D("n4 n6 r5 b6"), fallos: 1 }).dados[1].cancelado, true);
});

test("los éxitos de seducción compensan la dificultad (52)", () => assert.equal(balance("n1 n2 r6 b3 b3 b2", { fallos: 3, autos: 4 }), 3));

test("activar aspectos: 6 dobles a favor, 1 que fallan en contra (38-39)", () => {
  assert.equal(balance("n6 b6 b2", { seisDoble: true }), 4);
  assert.equal(balance("n1 n4", { unoFalla: true }), 0);
  assert.equal(balance("n1 n4"), 1);
});

test("mover puntos (22) y elegir el mejor reparto", () => {
  assert.equal(R.puedeMover({ tipo: "complementario", valor: 1 }, 1), false);
  assert.equal(R.puedeMover({ tipo: "accion", valor: 1 }, 1), true);
  assert.equal(R.puedeMover({ tipo: "accion", valor: 6 }, 1), false);
  const t = { dados: D("n3 n2 b5 b1") };
  assert.equal(R.evaluar({ dados: R.mejorReparto(t, 2) }).balance, 1);
  assert.equal(R.puntosMovidos(R.mejorReparto({ dados: D("n1 n1") }, 1)), 0);
  assert.equal(R.evaluar({ dados: R.mejorReparto({ dados: D("n4 n5") }, 1, -1) }).balance, 1);
});

test("los dados de tensión no se repiten y el resto solo una vez (22)", () => {
  assert.equal(R.puedeRepetir({ tipo: "tension" }), false);
  assert.equal(R.puedeRepetir({ tipo: "accion", repetido: true }), false);
  assert.equal(R.puedeRepetir({ tipo: "complementario" }), true);
});

test("tabla de resultados (23)", () => {
  assert.deepEqual([-3, -2, -1, 0, 1, 2, 3, 5].map(b => R.resultadoDesafio(b).clave), ["noAdemas", "noAdemas", "no", "noPero", "siPero", "si", "siAdemas", "siAdemas"]);
});

test("daño y heridas (42-46)", () => {
  assert.equal(R.danoAtaque({ dados: D("n4 n5 n6"), fallos: 2 }, 3), 3);
  assert.equal(R.danoAtaque({ dados: D("r6 n1 b1"), fallos: 0 }, 7), 0);
  assert.equal(R.danoAtaque({ dados: D("r6 n1 b2") }, 7), 14);
  assert.equal(R.danoAtaque({ dados: D("n4 b6") }, 7, { complementariosA1: true }), 8);
  assert.equal(R.gravedad(10, 5), 2);
  assert.equal(R.gravedad(4, 5), 0);
  assert.equal(R.gravedad(99, 5), 4);
  assert.equal(R.maxResistencia(5, 2), 10);
});

test("puntuaciones de Brandon Chandler (18)", () => {
  assert.deepEqual(R.derivadas({ fortaleza: 2, reflejos: 3, voluntad: 3, intelecto: 4 }), { iniciativa: 7, defensa: 2, aguante: 5 });
});

test("persecución de Cougar y Papaleguas (49-50)", () => {
  let p = R.avanzarPersecucion(2, true);
  p = R.avanzarPersecucion(p.distancia, true);
  assert.equal(p.distancia, 0);
  assert.equal(R.avanzarPersecucion(0, true, true).fin, "atrapado");
  assert.equal(R.avanzarPersecucion(0, false, true).distancia, 1);
  assert.equal(R.avanzarPersecucion(3, false).fin, "huido");
});

test("intimidar entre 0 y 4 (53)", () => {
  assert.equal(R.dificultadIntimidar([-1, -1]), 0);
  assert.equal(R.dificultadIntimidar([1, 1, 1, 1]), 4);
});

test("el cigarrillo de la Resistencia se dibuja con cualquier valor", async () => {
  const { cigarro } = await import("../module/cigarro.mjs");
  for (const v of [0, 1, 25, 50, 100, 140, NaN]) assert.doesNotMatch(cigarro(v), /NaN|undefined|Infinity/);
  assert.match(cigarro(0), /apagado/); assert.doesNotMatch(cigarro(0), /class="humo/);
  assert.match(cigarro(25), /bajo/); assert.doesNotMatch(cigarro(26), /bajo/);
});
