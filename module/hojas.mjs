import { BS, ID, RUTA, icono } from "./config.mjs";
import { abrirEncrucijada, abrirTirada, anotarAspecto, elementoNarrativo } from "./tirada.mjs";
import { ponerEnEscena } from "./director.mjs";
import { t as tr, registraDatos } from "./i18n.mjs";
import { cigarro } from "./cigarro.mjs";
import { unaVezCada } from "./uno-a-uno.mjs";

import { delFormulario } from "./guardado.mjs";
const { DialogV2, HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheetV2, ItemSheetV2 } = foundry.applications.sheets;
const TextEditor = foundry.applications.ux.TextEditor.implementation;
const enriquecer = (doc, v) => TextEditor.enrichHTML(v ?? "", { relativeTo: doc, secrets: doc.isOwner });

async function elegirImagen() {
  if (!this.isEditable) return;
  const FP = foundry.applications.apps.FilePicker.implementation;
  return new FP({ type: "image", current: this.document.img, callback: img => this.document.update({ img }) }).browse();
}

const NUEVO = { rasgo: "Rasgo nuevo", hito: "Hito nuevo", complicacion: "Complicación nueva", arma: "Arma nueva", proteccion: "Protección nueva", posesion: "Posesión nueva", impulso: "Impulso nuevo" };

class HojaBase extends HandlebarsApplicationMixin(ActorSheetV2) {
  /** Lo que el esquema rechazaría se ajusta o se queda como estaba: un solo valor malo no puede dejar la hoja sin guardar. */
  _processFormData(ev, form, fd) { return delFormulario(this, super._processFormData(ev, form, fd)); }
  static DEFAULT_OPTIONS = {
    classes: ["blacksad", "bs-hoja"],
    window: { resizable: true },
    form: { submitOnChange: true, closeOnSubmit: false },
    actions: { elegirImagen }
  };

  get actor() { return this.document; }

  async _onRender(ctx, opciones) {
    await super._onRender(ctx, opciones);
    unaLinea(this.element);
  }
}

/** Nombres y conceptos largos: el campo crece hacia abajo en vez de cortarse. Intro confirma, no parte la línea. */
function unaLinea(raiz) {
  const crece = typeof CSS !== "undefined" && CSS.supports?.("field-sizing", "content");
  for (const el of raiz.querySelectorAll("textarea[rows='1']")) {
    const ajusta = () => { if (!crece) { el.style.height = "auto"; el.style.height = `${el.scrollHeight}px`; } };
    el.addEventListener("keydown", ev => { if (ev.key === "Enter") { ev.preventDefault(); el.blur(); } });
    el.addEventListener("input", () => { if (/[\r\n]/.test(el.value)) el.value = el.value.replace(/\s*[\r\n]+\s*/g, " "); ajusta(); });
    ajusta();
  }
}

export class HojaPersonaje extends HojaBase {
  static DEFAULT_OPTIONS = {
    classes: ["bs-personaje"],
    position: { width: 800, height: 860 },
    actions: unaVezCada({
      editar: HojaPersonaje.#editar,
      caracteristica: HojaPersonaje.#caracteristica,
      rasgo: HojaPersonaje.#rasgo,
      aspecto: HojaPersonaje.#aspecto,
      anotar: HojaPersonaje.#anotar,
      crear: HojaPersonaje.#crear,
      abrir: HojaPersonaje.#abrir,
      borrar: HojaPersonaje.#borrar,
      equipar: HojaPersonaje.#equipar,
      atacar: HojaPersonaje.#atacar,
      tirar: HojaPersonaje.#tirar,
      encrucijada() { return abrirEncrucijada(this.actor); },
      fijar: HojaPersonaje.#fijar,
      salud: HojaPersonaje.#salud,
      descansar() { return this.actor.descansar(); },
      flaqueza() { return this.actor.sacarFuerzas(); },
      impulso: HojaPersonaje.#impulso,
      quitarImpulso() { return this.actor.update({ "system.impulso": "" }); },
      compendio: (ev, el) => game.packs.get(`${ID}.${el.dataset.pack}`)?.render({ force: true }),
      terminar: HojaPersonaje.#terminar
    })
  };

  static PARTS = { hoja: { template: `${RUTA}/templates/personaje.hbs`, scrollable: [""] } };

  /** Modo edición: abierto al crear el personaje, cerrado al jugar. */
  _edicion = null;

  async _prepareContext(opciones) {
    const ctx = await super._prepareContext(opciones);
    const actor = this.actor;
    const s = actor.system;
    const edicion = this.isEditable && (this._edicion ?? s.creacion);
    const de = tipo => actor.itemTypes[tipo].slice().sort((a, b) => a.sort - b.sort);
    const rasgos = de("rasgo");
    const circulos = (valor, max) => Array.from({ length: Math.min(200, Math.max(max, valor)) }, (_, i) => ({ n: i + 1, lleno: i < valor }));
    const impulsos = await this.#impulsos();
    return Object.assign(ctx, {
      actor, s, fuente: actor._source.system, nombreClase: actor.name.length > 34 ? "nombre-largo" : actor.name.length > 18 ? "nombre-medio" : "", edicion, editable: this.isEditable, principal: actor.esPrincipal,
      tinta: actor.esPrincipal ? s.moralidad : 1,
      caracteristicas: Object.entries(BS.caracteristicas).map(([k, c]) => ({
        k, ...c, valor: s.caracteristicas[k].value,
        dados: Array.from({ length: 6 }, (_, i) => ({ n: i + 1, tipo: i < s.caracteristicas[k].value ? "accion" : "complementario" })),
        rasgos: rasgos.filter(r => r.system.caracteristica === k)
      })),
      hitos: de("hito"), complicaciones: de("complicacion"),
      temporales: de("aspecto").map(i => ({ id: i.id, name: i.name, signo: i.system.signo, duracion: BS.duraciones[i.system.duracion], dificultad: i.system.dificultad })),
      armas: de("arma").map(i => ({ id: i.id, name: i.name, img: i.img, alcance: BS.alcances[i.system.alcance].label, dano: i.system.base === "fortaleza" ? s.caracteristicas.fortaleza.value + i.system.valor : i.system.valor })),
      protecciones: de("proteccion"), posesiones: de("posesion"),
      punos: s.caracteristicas.fortaleza.value,
      resistencia: { ...s.resistencia, dibujo: cigarro(s.resistencia.max ? s.resistencia.value / s.resistencia.max * 100 : 0) },
      superacion: actor.esPrincipal ? circulos(s.superacion, 10) : null,
      instinto: actor.esPrincipal ? circulos(s.instinto, 5) : null,
      moral: actor.esPrincipal ? BS.moralidad[s.moralidad]?.[1] : null,
      niveles: BS.salud.map((label, i) => ({ i, label, nota: BS.notaSalud[i], activo: i === s.salud, pasado: i < s.salud })),
      heridas: s.heridas.map(h => ({ ...h, label: BS.heridas[h.grado] })),
      recuperacion: BS.recuperacion[s.salud],
      impulsos, impulsoActivo: impulsos.find(i => (i.clave || i.nombre) === s.impulso)?.nombre ?? s.impulso,
      puedeInstinto: !actor.esPrincipal || (s.instinto > 0 && !s.instintoBloqueado && !s.impulso),
      influjos: Object.values(s.seduccion ?? {}).filter(x => x.exitos),
      creacion: actor.estadoCreacion,
      historiaHTML: await enriquecer(actor, s.historia)
    });
  }

  /** Impulsos del compendio, más los que se hayan creado en el mundo o en el personaje (36). */
  async #impulsos() {
    const pack = await game.packs.get(`${ID}.impulsos`)?.getDocuments() ?? [];
    const orden = i => { const n = BS.impulsos.indexOf(i.system.clave); return n < 0 ? 99 : n; };
    return [...pack, ...game.items.filter(i => i.type === "impulso"), ...this.actor.itemTypes.impulso]
      .sort((a, b) => orden(a) - orden(b))
      .map(i => ({ uuid: i.uuid, nombre: i.name, clave: i.system.clave, texto: i.system.descripcion.replace(/<p><em>Manual.*$/s, "").replace(/<[^>]+>/g, "") }));
  }

  async _onRender(ctx, opciones) {
    await super._onRender(ctx, opciones);
    const html = this.element;
    html.querySelectorAll("[data-campo]").forEach(el => el.addEventListener("change", ev => {
      ev.stopPropagation();
      this.#item(el)?.update({ [el.dataset.campo]: el.type === "number" ? Number(el.value) || 0 : el.value });
    }));
    // «-5» resta, «+5» suma y «5» fija la Resistencia.
    html.querySelector("[data-resistencia]")?.addEventListener("change", ev => {
      ev.stopPropagation();
      const t = ev.target.value.trim().replace("−", "-");
      const n = Number(t);
      if (Number.isNaN(n) || t === "") return this.render();
      const { value, max } = this.actor.system.resistencia;
      this.actor.update({ "system.resistencia.value": Math.clamp(/^[+-]/.test(t) ? value + n : n, 0, max) });
    });
    html.querySelectorAll("[data-item-id][draggable='true']").forEach(el => el.addEventListener("dragstart", ev => {
      const item = this.#item(el);
      if (item) ev.dataTransfer.setData("text/plain", JSON.stringify(item.toDragData()));
    }));
  }

  /** Posesiones iguales se apilan; el resto entra tal cual. */
  async _onDropItem(ev, item) {
    if (!this.isEditable) return null;
    const igual = item?.type === "posesion" && item.parent !== this.actor && this.actor.items.find(i => i.type === "posesion" && i.name === item.name);
    if (igual) return igual.update({ "system.cantidad": igual.system.cantidad + item.system.cantidad });
    return super._onDropItem(ev, item);
  }

  #item(el) { return this.actor.items.get(el.closest("[data-item-id]")?.dataset.itemId); }

  static #editar() { this._edicion = !(this._edicion ?? this.actor.system.creacion); return this.render(); }

  static #caracteristica(ev, el) {
    const k = el.dataset.k;
    if (el.dataset.n && this._edicion !== false && (this._edicion || this.actor.system.creacion)) {
      return this.actor.update({ [`system.caracteristicas.${k}.value`]: Math.min(5, Number(el.dataset.n)) });
    }
    return abrirTirada(this.actor, { caracteristica: k, modo: game.user.targets.size ? "enfrentamiento" : "desafio", rapido: ev.shiftKey });
  }

  static #rasgo(ev, el) {
    const r = this.#item(el);
    return abrirTirada(this.actor, { caracteristica: r.system.caracteristica, rasgo: r.id, modo: game.user.targets.size ? "enfrentamiento" : "desafio", rapido: ev.shiftKey });
  }

  static #aspecto(ev, el) { return elementoNarrativo(this.actor, el.dataset.nombre, el.closest("[data-item-id]")?.dataset.itemId); }
  static #anotar(ev, el) { return anotarAspecto(this.actor, { signo: el.dataset.signo }); }

  static async #crear(ev, el) {
    const { tipo, caracteristica } = el.dataset;
    const img = caracteristica ? icono(`rasgo-${caracteristica}`) : undefined;
    const [item] = await this.actor.createEmbeddedDocuments("Item", [{ name: NUEVO[tipo], type: tipo, ...(img ? { img } : {}), system: caracteristica ? { caracteristica } : {} }]);
    if (["arma", "proteccion", "impulso"].includes(tipo)) return item.sheet.render({ force: true });
    // El foco va al nombre recién creado.
    await this.render();
    const campo = this.element.querySelector(`[data-item-id="${item.id}"] [data-campo="name"]`);
    campo?.focus();
    campo?.select();
  }

  static #abrir(ev, el) { return this.#item(el)?.sheet.render({ force: true }); }

  static async #borrar(ev, el) {
    const item = this.#item(el);
    if (!item) return;
    const ok = ev.shiftKey || item.type === "aspecto" || await DialogV2.confirm({ window: { title: tr("blacksad.UI.EliminarP", { p: BS.tiposItem[item.type].toLowerCase() }) }, classes: ["blacksad", "bs-dialogo"], rejectClose: false, content: `<p>${tr("blacksad.UI.EliminarNameDeName2", { name: foundry.utils.escapeHTML(item.name), name2: foundry.utils.escapeHTML(this.actor.name) })}</p>` });
    if (ok) return item.delete();
  }

  static #equipar(ev, el) { const i = this.#item(el); return i?.update({ "system.equipada": !i.system.equipada }); }
  static #atacar(ev, el) { return abrirTirada(this.actor, { modo: "ataque", arma: this.#item(el) ?? null }); }
  static #tirar(ev, el) { return abrirTirada(this.actor, { modo: el.dataset.modo }); }

  /** Círculos: el último lleno se vacía, el resto fija el valor. */
  static #fijar(ev, el) {
    const n = Number(el.dataset.n);
    const actual = this.actor.system[el.dataset.que];
    return this.actor.update({ [`system.${el.dataset.que}`]: n === actual ? n - 1 : n });
  }

  static #salud(ev, el) {
    const n = Number(el.dataset.n);
    return this.actor.update({ "system.salud": n, ...(n ? {} : { "system.heridas": [] }) });
  }

  static async #impulso(ev, el) { return this.actor.activarImpulso(await fromUuid(el.dataset.uuid)); }

  static async #terminar() {
    const estado = this.actor.estadoCreacion;
    const falta = estado && !estado.completo ? `<p>${tr("blacksad.UI.FaltaParaEmpezar")}</p><ul class="bs-falta">${estado.pasos.filter(p => !p.hecho).map(p => `<li><strong>${p.texto}</strong>: ${foundry.utils.escapeHTML(p.detalle)}</li>`).join("")}</ul>` : "";
    // Un personaje a medias solo entra en juego con el visto bueno del director.
    if (falta && !game.user.isGM) return DialogV2.prompt({ window: { title: tr("blacksad.UI.EmpezarAJugar") }, classes: ["blacksad", "bs-dialogo"], position: { width: 440 }, rejectClose: false, content: `<p>${tr("blacksad.UI.SoloElDirectorIncompleto")}</p>${falta}` });
    const c = this.actor.system.caracteristicas;
    const base = c.voluntad.value + c.intelecto.value;
    const v = await DialogV2.wait({
      window: { title: tr("blacksad.UI.EmpezarAJugar") }, classes: ["blacksad", "bs-dialogo"], position: { width: 440 }, rejectClose: false,
      content: `${falta}<p>${tr("blacksad.UI.LaConcienciaInicialEsVoluntadIntelecto")}</p>
        ${[-1, 0, 1, 2].filter(x => base - x >= 0 && base - x <= 10).map(x => `<label class="bs-check"><input type="radio" name="cambio" value="${x}" ${x === 0 ? "checked" : ""}> ${tr("blacksad.UI.ConcienciaXInstintoX2", { x: base - x, x2: 2 + x })}</label>`).join("")}`,
      buttons: [{ action: "ok", label: tr("blacksad.UI.Empezar"), default: true, callback: (ev, b) => ({ cambio: Number(b.form.elements.cambio.value) }) }]
    });
    if (!v || typeof v !== "object") return;
    this._edicion = null;
    return this.actor.terminarCreacion(v.cambio);
  }
}

export class HojaEscenario extends HojaBase {
  static DEFAULT_OPTIONS = {
    classes: ["bs-escenario"], position: { width: 560, height: 620 },
    actions: { ponerEnEscena() { return ponerEnEscena(this.actor); } }
  };

  static PARTS = { hoja: { template: `${RUTA}/templates/escenario.hbs`, scrollable: [""] } };

  async _prepareContext(opciones) {
    const ctx = await super._prepareContext(opciones);
    return Object.assign(ctx, { actor: this.actor, s: this.actor.system, editable: this.isEditable, gm: game.user.isGM, texto: this.actor.system.descriptores.join("\n"), descripcionHTML: await enriquecer(this.actor, this.actor.system.descripcion) });
  }

  async _onRender(ctx, opciones) {
    await super._onRender(ctx, opciones);
    this.element.querySelector("[data-descriptores]")?.addEventListener("change", ev => {
      ev.stopPropagation();
      this.actor.update({ "system.descriptores": ev.target.value.split("\n").map(x => x.trim()).filter(Boolean) });
    });
  }
}

export class HojaObjeto extends HandlebarsApplicationMixin(ItemSheetV2) {
  /** Lo que el esquema rechazaría se ajusta o se queda como estaba: un solo valor malo no puede dejar la hoja sin guardar. */
  _processFormData(ev, form, fd) { return delFormulario(this, super._processFormData(ev, form, fd)); }
  static DEFAULT_OPTIONS = {
    classes: ["blacksad", "bs-hoja", "bs-objeto"], position: { width: 460, height: 480 },
    window: { resizable: true }, form: { submitOnChange: true, closeOnSubmit: false },
    actions: { elegirImagen }
  };

  static PARTS = { hoja: { template: `${RUTA}/templates/objeto.hbs`, scrollable: [""] } };

  async _prepareContext(opciones) {
    const ctx = await super._prepareContext(opciones);
    const i = this.item;
    return Object.assign(ctx, {
      item: i, s: i.system, editable: this.isEditable, tipo: BS.tiposItem[i.type], es: { [i.type]: true },
      caracteristicas: Object.fromEntries(Object.entries(BS.caracteristicas).map(([k, v]) => [k, v.label])),
      alcances: Object.fromEntries(Object.entries(BS.alcances).map(([k, v]) => [k, `${v.label} (${v.distancia})`])),
      bases: { fortaleza: tr("blacksad.UI.FortalezaMas"), fijo: tr("blacksad.UI.Fijo") }, signos: BS.signos, duraciones: BS.duraciones,
      descripcionHTML: await enriquecer(i, i.system.descripcion)
    });
  }
}

registraDatos({ NUEVO });
