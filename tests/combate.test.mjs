// Orden de viñetas al adelantarse, retrasarse y sorprender, con empates de Iniciativa.
import test from "node:test";
import assert from "node:assert/strict";
import "./simulador.mjs";

globalThis.Combat = class {
  constructor(lista) {
    this.round = 1; this.turn = 0; this.started = true;
    this.lista = lista.map(([id, initiative, type = "secundario"]) => ({ id, name: id, initiative, parent: this, flags: {}, isOwner: true,
      actor: { type, name: id, gastarSuperacion: async () => true }, getFlag(_, k) { return this.flags[k]; }, async setFlag(_, k, v) { this.flags[k] = v; this.parent.setupTurns(); } }));
    this.setupTurns();
  }
  setupTurns() { return this.turns = this.lista.slice().sort(this._sortCombatants); }
  get combatant() { return this.turns[this.turn]; }
  _onUpdate() {}
  async update(c) { Object.assign(this, c); this._onUpdate(c, {}, "gm"); }
  async nextTurn() { if (this.turn + 1 >= this.turns.length) return this.nextRound(); await this.update({ turn: this.turn + 1 }); return this; }
  async nextRound() { await this.update({ round: this.round + 1, turn: 0 }); return this; }
};
const { BSCombat } = await import("../module/combate.mjs");
const orden = c => c.turns.map(t => t.id).join("");
const quien = (c, id) => c.turns.find(t => t.id === id);

test("a igual Iniciativa actúan antes los principales (41)", () => assert.equal(orden(new BSCombat([["a", 5], ["b", 7], ["c", 7, "personaje"]])), "cba"));

test("adelantarse con empates no repite viñeta a nadie y dura una página", async () => {
  const c = new BSCombat([["a", 7], ["b", 7], ["c", 7], ["d", 3], ["e", 2]]);
  await c.nextTurn();
  await c.adelantar(quien(c, "e"));
  assert.equal(orden(c), "aebcd"); assert.equal(c.combatant.id, "e");
  await c.nextTurn(); assert.equal(c.combatant.id, "b");
  await c.adelantar(quien(c, "d"));
  assert.equal(orden(c), "aedbc"); assert.equal(c.combatant.id, "d");
  await c.nextRound();
  assert.equal(orden(c), "abcde");
});

test("quien ya ha actuado no puede adelantarse", async () => {
  const c = new BSCombat([["a", 7], ["b", 5], ["c", 3]]);
  await c.nextTurn(); await c.adelantar(quien(c, "a"));
  assert.equal(orden(c), "abc");
});

test("retrasarse va justo detrás del siguiente, también con empates", async () => {
  const c = new BSCombat([["a", 7], ["b", 7], ["c", 7]]);
  await c.retrasar(quien(c, "a"));
  assert.equal(orden(c), "bac"); assert.equal(c.combatant.id, "b");
  await c.nextTurn(); await c.retrasar(quien(c, "a"));
  assert.equal(orden(c), "bca"); assert.equal(c.combatant.id, "c");
});

test("los sorprendidos no actúan en la primera página (41)", async () => {
  const c = new BSCombat([["a", 7], ["b", 5], ["c", 3]]);
  quien(c, "b").flags.sorprendido = true;
  await c.nextTurn(); assert.equal(c.combatant.id, "c");
  await c.nextTurn(); assert.equal(c.round, 2);
  await c.nextTurn(); assert.equal(c.combatant.id, "b");
});
