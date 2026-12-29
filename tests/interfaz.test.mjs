// Permisos de los botones del chat, vista previa del diálogo y lista de combate, sobre un DOM real.
import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { cargar, director, jugador, leerPack, pintar, simulador as sim } from "./simulador.mjs";

const { window } = new JSDOM("<!doctype html>");
globalThis.document = window.document;
globalThis.FormData = window.FormData;
const B = await cargar();
const icon = leerPack("iconicos");
const crear = (n, dueno = null) => { const a = new B.BSActor({ ...structuredClone(icon.find(x => x.name === n)), _id: undefined }); a.dueno = dueno; return a; };
const con = u => { game.user = u; game.userId = u.id; };
const base = { rasgo: "", caracteristica: "intelecto", dificultad: 0, tension: 0, extra: 0, autos: 0, equipo: 0, intimidar: [], visibilidad: "public" };
const tirar = (a, o, v, d) => { sim.respuestas.push({ ...base, ...v }); sim.dados.push(...d); return B.abrirTirada(a, o); };
const T = m => m.getFlag("blacksad", "tirada");
/** Tarjeta tal y como la ve un usuario. */
const ver = (m, u) => { con(u); const li = document.createElement("li"); li.innerHTML = m._source.content; B.prepararMensaje(m, li); return li; };
const botones = li => [...li.querySelectorAll(".bs-botones [data-bs]")].map(b => b.dataset.bs);
const apuntar = a => { for (const u of [director, jugador]) { u.targets.clear(); if (a) u.targets.add({ actor: a, name: a.name, document: { uuid: a.uuid } }); } };
const pulsa = async (li, sel) => { li.querySelector(sel).click(); await new Promise(r => setTimeout(r, 20)); };
const otro = { id: "otro", name: "Otro", isGM: false, targets: new Set(), character: null };

test.beforeEach(() => { con(director); apuntar(null); sim.dados = []; sim.respuestas = []; sim.avisos = []; });

test("una tirada abierta: el dueño la maneja, otro jugador solo puede ir en contra, un mirón nada", async () => {
  const a = crear("John Blacksad", jugador);
  con(jugador);
  const m = await tirar(a, { caracteristica: "intelecto" }, { rasgo: a.items.find(i => i.name === "Seguir pistas").id }, [3, 2, 5, 1, 3, 4]);
  assert.deepEqual(botones(ver(m, jugador)), ["mejor", "activar", "cerrar"]);
  assert.deepEqual(botones(ver(m, director)), ["mejor", "activar", "cerrar", "contra"]);
  otro.character = crear("Weekly", otro);
  assert.deepEqual(botones(ver(m, otro)), ["contra"]);
  otro.character = null;
  const li = ver(m, otro);
  assert.deepEqual(botones(li), []);
  assert.ok([...li.querySelectorAll("button.bs-dado")].every(b => b.disabled));
});

test("elegir dados y repetirlos pulsando de verdad", async () => {
  const a = crear("John Blacksad", jugador);
  con(jugador);
  const m = await tirar(a, { caracteristica: "intelecto" }, {}, [3, 2, 5, 1, 3, 4]);
  const li = ver(m, jugador);
  await pulsa(li, "[data-i='3']");
  assert.equal(li.querySelector("[data-i='3']").getAttribute("aria-pressed"), "true");
  sim.respuestas.push({ nombre: "Detective", sentido: "positivo" }); sim.dados.push(6);
  await pulsa(li, "[data-bs='activar']");
  assert.deepEqual([T(m).dados[3].valor, T(m).seisDoble], [6, true]);
});

test("el daño lo aplica quien controla al blanco, no el atacante", async () => {
  const a = crear("John Blacksad", jugador); const r = crear("Ribs");
  con(jugador); apuntar(r);
  const m = await tirar(a, { modo: "ataque" }, { defensa: "0", alcance: "inmediato" }, [4, 5, 6, 2, 3, 3]);
  await pulsa(ver(m, jugador), "[data-bs='cerrar']");
  assert.deepEqual(botones(ver(m, jugador)), []);
  assert.deepEqual(botones(ver(m, director)), ["danar"]);
});

test("oponerse aparece solo al cerrar y solo para el rival", async () => {
  const a = crear("John Blacksad", jugador); const w = crear("Weekly", otro);
  con(jugador); apuntar(w);
  const m = await tirar(a, { modo: "seduccion" }, {}, [4, 5, 6, 2, 3, 3]);
  assert.ok(!botones(ver(m, otro)).includes("oponerse"));
  await pulsa(ver(m, jugador), "[data-bs='cerrar']");
  assert.deepEqual(botones(ver(m, otro)), ["oponerse", "resistir"]);
  assert.deepEqual(botones(ver(m, jugador)), []);
});

test("sin director conectado, avisa en vez de callar", async () => {
  const a = crear("John Blacksad"); const m = await tirar(a, { caracteristica: "intelecto" }, {}, [4, 5, 6, 2, 3, 3]);
  otro.character = crear("Weekly", otro);
  const li = ver(m, otro);
  const antes = game.messages.size;
  game.users.activeGM = null;
  await pulsa(li, "[data-i='0']"); await pulsa(li, "[data-bs='contra']");
  game.users.activeGM = director;
  assert.equal(game.messages.size, antes);
  assert.match(sim.avisos.at(-1), /director/);
});

test("vista previa: reserva, fallos y alcance del arma", async () => {
  const a = crear("John Blacksad"); const r = crear("Ribs"); apuntar(r);
  const escopeta = new B.BSItem({ ...leerPack("armas").find(x => x.name === "Escopeta del 12"), _id: undefined });
  const montar = async (o, f) => {
    sim.respuestas.push(d => {
      const raiz = document.createElement("dialog");
      raiz.innerHTML = `<form>${d.content}<button type="button" data-action="tirar"></button></form>`;
      d.render(null, { element: raiz });
      f(raiz, () => raiz.querySelector("form").dispatchEvent(new window.Event("change")));
      return null;
    });
    await B.abrirTirada(a, o);
  };
  await montar({ modo: "ataque", arma: escopeta }, (raiz, cambia) => {
    const dados = t => raiz.querySelectorAll(`[data-reserva] .${t}`).length;
    assert.deepEqual([dados("accion"), dados("complementario")], [4, 2]);
    assert.match(raiz.querySelector("[data-reserva]").textContent, /2 fallos en contra/);
    raiz.querySelector("[name=tension][value='2']").checked = true; cambia();
    assert.deepEqual([dados("accion"), dados("tension"), dados("complementario")], [4, 2, 0]);
    raiz.querySelector("[name=alcance]").value = "largo"; cambia();
    assert.ok(raiz.querySelector("[data-action=tirar]").disabled);
    raiz.querySelector("[name=alcance]").value = "corto"; cambia();
    assert.match(raiz.querySelector("[data-reserva]").textContent, /3 fallos/);
    raiz.querySelector("[name=indefenso]").checked = true; cambia();
    assert.match(raiz.querySelector("[data-reserva]").textContent, /Sin fallos/);
  });
  for (const modo of ["desafio", "enfrentamiento", "tentacion", "redencion", "instinto", "intimidacion", "seduccion", "peligro"]) {
    let texto; await montar({ modo }, raiz => { texto = raiz.querySelector("[data-reserva]").textContent; });
    assert.match(texto, /fallos? en contra/i, modo);
  }
});

test("las hojas se pintan para dueño y observador, con todo tipo de actores", async () => {
  for (const d of [...icon.slice(0, 3), ...leerPack("secundarios").slice(0, 3)]) for (const editable of [true, false]) {
    const h = new B.HojaPersonaje(new B.BSActor({ ...structuredClone(d), _id: undefined })); h.isEditable = editable;
    const div = document.createElement("div"); div.innerHTML = pintar("templates/personaje.hbs", await h._prepareContext({}));
    assert.equal(div.children.length, 1, "la plantilla debe tener una sola raíz");
    if (!editable) assert.equal(div.querySelectorAll("input:not(:disabled), select:not(:disabled)").length, 0);
  }
});
