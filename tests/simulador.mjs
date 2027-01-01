// Imitación mínima de Foundry para ejecutar el sistema fuera del navegador. Solo lo que usa Blacksad.
import fs from "node:fs";
import Handlebars from "handlebars";
import { i18n, localize } from "./i18n-simulado.mjs";

const raiz = new URL("..", import.meta.url).pathname;
const get = (o, r) => r.split(".").reduce((a, k) => a?.[k], o);
const set = (o, r, v) => { const p = r.split("."); const u = p.pop(); let a = o; for (const k of p) a = a[k] ??= {}; a[u] = v; };
const esObj = v => v && typeof v === "object" && !Array.isArray(v);
const mezclar = (a, b) => { for (const [k, v] of Object.entries(b)) { if (k.includes(".")) { const e = {}; set(e, k, v); mezclar(a, e); } else if (esObj(v) && esObj(a[k])) mezclar(a[k], v); else a[k] = v; } return a; };
const clon = v => structuredClone(v);

/* Campos */
class Campo { constructor(o = {}) { this.o = o; } inicial() { return clon(this.o.initial); } limpia(v) { return v === undefined ? this.inicial() : v; } }
class Numero extends Campo {
  limpia(v) {
    if (v === undefined) return this.inicial();
    if (v === null) { if (this.o.nullable) return null; throw new Error("nulo no admitido"); }
    if (typeof v !== "number" || Number.isNaN(v)) throw new Error(`no es un número: ${v}`);
    if ((this.o.min !== undefined && v < this.o.min) || (this.o.max !== undefined && v > this.o.max) || (this.o.integer && !Number.isInteger(v))) throw new Error(`fuera de rango: ${v} ${JSON.stringify(this.o)}`);
    return v;
  }
}
class Texto extends Campo { limpia(v) { v ??= this.inicial(); const c = this.o.choices?.(); if (c && !c.includes(v)) throw new Error(`opción no válida: ${v}`); return v; } }
class Esquema extends Campo { constructor(c) { super(); this.c = c; } limpia(v = {}) { for (const k of Object.keys(v)) if (!(k in this.c)) throw new Error(`campo desconocido: ${k}`); return Object.fromEntries(Object.entries(this.c).map(([k, f]) => { try { return [k, f.limpia(v[k])]; } catch (e) { throw new Error(`${k}: ${e.message}`); } })); } }
class Lista extends Campo { constructor(c) { super(); this.c = c; } limpia(v = []) { return v.map(x => this.c.limpia(x)); } }
class Objeto extends Campo { limpia(v = {}) { return v; } }

class TypeDataModel { toObject() { return clon(this.parent._source.system); } }
class Coleccion extends Map {
  filter(f) { return [...this.values()].filter(f); } find(f) { return this.filter(f)[0]; } map(f) { return [...this.values()].map(f); } some(f) { return this.filter(f).length > 0; }
  get contents() { return [...this.values()]; } [Symbol.iterator]() { return this.values(); }
}

let cuenta = 0;
const id = () => `id${String(++cuenta).padStart(14, "0")}`;
const registro = new Map();
class Documento {
  constructor(datos, padre = null) {
    this.id = datos._id ?? id(); this.parent = padre;
    this._source = clon(datos); this._source.flags ??= {}; this._source.system ??= {};
    this._source.img ??= this.constructor.getDefaultArtwork?.(datos).img;
    this.preparar();
    registro.set(this.uuid, this);
  }
  get uuid() { return `${this.parent ? `${this.parent.uuid}.` : ""}${this.documentName}.${this.id}`; }
  get name() { return this._source.name; } get type() { return this._source.type; } get img() { return this._source.img; } get flags() { return this._source.flags; } get sort() { return this._source.sort ?? 0; }
  get isOwner() { return game.user.isGM || this.dueno === game.user || !!this.parent?.isOwner; }
  testUserPermission(u) { return u.isGM || this.dueno === u; }
  getFlag(a, k) { return get(this.flags, `${a}.${k}`); }
  preparar() {
    const M = CONFIG[this.documentName]?.dataModels?.[this.type]; if (!M) return;
    this._source.system = new Esquema(M.defineSchema()).limpia(this._source.system);
    this.system = Object.assign(new M(), clon(this._source.system)); this.system.parent = this;
    this.system.prepareDerivedData?.();
  }
  updateSource(d) { mezclar(this._source, clon(d)); this.preparar(); }
  async update(d) { const c = mezclar({}, clon(d)); mezclar(this._source, clon(d)); this.preparar(); this._onUpdate?.(c, {}, game.userId); return this; }
  async delete() { this.parent?.items.delete(this.id); }
}
class Item extends Documento { get documentName() { return "Item"; } _onUpdate() {} }
class Actor extends Documento {
  constructor(d) { super({ ...d, items: undefined }); this.items = new Coleccion(); this.statuses = new Set(); for (const i of d.items ?? []) this.#mete(i); this.preparar(); game.actors.set(this.id, this); }
  get documentName() { return "Actor"; }
  #mete(i) { const x = new CONFIG.Item.documentClass(i, this); this.items.set(x.id, x); return x; }
  get itemTypes() { return Object.fromEntries(Object.keys(CONFIG.Item.dataModels).map(t => [t, this.items.filter(i => i.type === t)])); }
  async createEmbeddedDocuments(_, l) { return l.map(i => this.#mete(i)); }
  async deleteEmbeddedDocuments(_, l) { l.forEach(i => this.items.delete(i)); }
  async toggleStatusEffect(s, { active }) { active ? this.statuses.add(s) : this.statuses.delete(s); }
  getActiveTokens() { return []; } _onUpdate() {} async _preCreate() {}
  get hasPlayerOwner() { return !!this.dueno; }
}
class ChatMessage extends Documento {
  constructor(d) { super(d); this.author = game.user; this.visible = true; }
  get documentName() { return "ChatMessage"; } get isAuthor() { return this.author === game.user; } get isOwner() { return game.user.isGM || this.isAuthor; }
  static getSpeaker({ actor } = {}) { return { alias: actor?.name }; }
  static async create(d) { const m = new ChatMessage(d); game.messages.set(m.id, m); await comoGM(() => simulador.alCrear?.(m)); return m; }
  async update(d) { const c = mezclar({}, clon(d)); for (const k of Object.keys(d)) set(this._source, k, clon(d[k])); await comoGM(() => simulador.alActualizar?.(this, c)); return this; }
  static applyRollMode() {}
}
// Los hooks del director se ejecutan en su cliente.
async function comoGM(f) { const u = game.user; game.user = gm; game.userId = gm.id; try { await f(); } finally { game.user = u; game.userId = u.id; } }

export const simulador = { dados: [], respuestas: [], avisos: [], alCrear: null, alActualizar: null };
class Roll {
  constructor(f) { this.dice = [...f.matchAll(/(\d+)d6/g)].map(m => ({ n: Number(m[1]), options: {}, results: [] })); }
  async evaluate() { for (const d of this.dice) d.results = Array.from({ length: d.n }, () => ({ result: simulador.dados.shift() ?? 1 + Math.floor(Math.random() * 6) })); return this; }
}
const gm = { id: "gm", name: "Director", isGM: true, targets: new Set(), character: null };
export const jugador = { id: "pj", name: "Jugador", isGM: false, targets: new Set(), character: null };
export const director = gm;

class Hoja { constructor(d) { this.document = d; this.isEditable = true; } get item() { return this.document; } async _prepareContext() { return {}; } }
const ajustes = new Map();
Math.clamp ??= (v, a, b) => Math.min(b, Math.max(a, v));
Object.assign(globalThis, {
  Item, Actor, ChatMessage, Roll, Combat: class {}, Hooks: { on() {}, once() {} },
  fromUuidSync: u => registro.get(u) ?? null, fromUuid: async u => registro.get(u) ?? null,
  canvas: { tokens: { controlled: [] }, scene: null, grid: { distance: 1 } },
  ui: { notifications: { warn: t => simulador.avisos.push(t), info: t => simulador.avisos.push(t), error: t => simulador.avisos.push(t) } },
  CONFIG: { Actor: { dataModels: {} }, Item: { dataModels: {} }, Dice: { rollModes: { publicroll: "Pública", gmroll: "Privada para el DJ", blindroll: "Oculta para el DJ", selfroll: "Solo para mí" } }, sounds: {} },
  game: {
    user: gm, userId: "gm", actors: new Coleccion(), items: new Coleccion(), messages: new Coleccion(), packs: new Map(), i18n,
    users: { activeGM: gm }, settings: { get: (a, k) => k === "rollMode" ? "publicroll" : clon(ajustes.get(k)), set: async (a, k, v) => { ajustes.set(k, v); }, register: (a, k, o) => ajustes.set(k, o.default) }
  },
  foundry: {
    abstract: { TypeDataModel }, data: { fields: { NumberField: Numero, StringField: Texto, BooleanField: Campo, HTMLField: Texto, SchemaField: Esquema, ArrayField: Lista, ObjectField: Objeto } },
    utils: { deepClone: v => v == null ? v : clon(v), getProperty: (o, r) => get(o, r), hasProperty: (o, r) => get(o, r) !== undefined, randomID: id, escapeHTML: s => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])) },
    applications: {
      api: { DialogV2: { wait: async o => { simulador.ultimoDialogo = o; const r = simulador.respuestas.shift(); return typeof r === "function" ? r(o) : r; }, confirm: async () => true }, ApplicationV2: Hoja, HandlebarsApplicationMixin: B => B },
      sheets: { ActorSheetV2: Hoja, ItemSheetV2: Hoja }, ux: { TextEditor: { implementation: { enrichHTML: async v => v } } }, apps: {},
      handlebars: { renderTemplate: async (r, d) => pintar(r.replace(/^systems\/blacksad\//, ""), d) }
    }
  }
});

const H = Handlebars.create();
H.registerHelper({ localize, eq: (a, b) => a === b, gt: (a, b) => a > b, or: (...a) => a.slice(0, -1).some(Boolean), checked: v => (v ? "checked" : ""), numberFormat: (v, o) => (o.hash.sign && v > 0 ? `+${v}` : `${v}`), selectOptions: (o, { hash }) => new H.SafeString(Object.entries(o).map(([k, v]) => `<option value="${k}" ${k === hash.selected ? "selected" : ""}>${v}</option>`).join("")) });
H.registerPartial("systems/blacksad/templates/lista-items.hbs", fs.readFileSync(`${raiz}templates/lista-items.hbs`, "utf8"));
const cache = new Map();
export function pintar(ruta, datos) {
  if (!cache.has(ruta)) cache.set(ruta, H.compile(fs.readFileSync(raiz + ruta, "utf8")));
  return cache.get(ruta)(datos, { allowProtoPropertiesByDefault: true, allowProtoMethodsByDefault: true });
}

export async function cargar() {
  const datos = await import("../module/datos.mjs");
  const { BSActor, BSItem } = await import("../module/actor.mjs");
  const tirada = await import("../module/tirada.mjs");
  const hojas = await import("../module/hojas.mjs");
  CONFIG.Actor.documentClass = BSActor; CONFIG.Item.documentClass = BSItem;
  Object.assign(CONFIG.Actor.dataModels, { personaje: datos.PersonajeData, secundario: datos.SecundarioData, escenario: datos.EscenarioData });
  Object.assign(CONFIG.Item.dataModels, datos.ITEMS);
  for (const [k, v] of Object.entries({ escena: { nombre: "", concepto: "", descriptores: [] }, persecucion: { activa: false }, prolongada: { activa: false }, complementariosA1: false })) ajustes.set(k, v);
  simulador.alCrear = tirada.alCrearMensaje;
  simulador.alActualizar = tirada.alActualizarMensaje;
  return { BSActor, BSItem, ...tirada, ...hojas, ...(await import("../module/tarjetas.mjs")) };
}

export const leerPack = pack => fs.readdirSync(`${raiz}packs-src/${pack}`).map(f => JSON.parse(fs.readFileSync(`${raiz}packs-src/${pack}/${f}`, "utf8")));

/** Pulsa un botón de una tarjeta con el usuario actual, pasando por la misma función que en el chat. */
export async function pulsar(prepararMensaje, mensaje, bs, datos = {}, elegidos = []) {
  let oyente;
  const boton = { dataset: { bs, ...datos }, disabled: false, closest: () => boton };
  const html = { classList: { add() {} }, contains: () => true, addEventListener: (_, f) => { oyente = f; }, querySelectorAll: q => (q.includes("aria-pressed='true'") ? elegidos.map(i => ({ dataset: { i } })) : []) };
  prepararMensaje(mensaje, html);
  await oyente({ target: boton, preventDefault() {} });
}
