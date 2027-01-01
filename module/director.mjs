import { BS, ID, RUTA } from "./config.mjs";
import { abrirTirada, actorDe } from "./tirada.mjs";
import { nota } from "./tarjetas.mjs";
import { t as tr } from "./i18n.mjs";

const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;

export const leerEscena = () => game.settings.get(ID, "escena");
const lineas = t => t.split("\n").map(x => x.trim()).filter(Boolean);
const confirmar = (title, texto) => DialogV2.confirm({ window: { title }, classes: ["blacksad", "bs-dialogo"], content: `<p>${texto}</p>`, rejectClose: false });

export async function ponerEnEscena(actor) {
  const { concepto, descriptores } = actor.system;
  await game.settings.set(ID, "escena", { nombre: actor.name, concepto, descriptores: [...descriptores] });
  return nota(null, actor.name, `<p>${concepto}</p><ul>${descriptores.map(d => `<li>${d}</li>`).join("")}</ul>`, { clase: "lugar" });
}

/** Mesa del caso: escenario activo, persecución, acción prolongada y reparto. Los jugadores la ven sin controles. */
export class PanelCaso extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "blacksad-caso", classes: ["blacksad", "bs-hoja", "bs-panel"], tag: "div",
    window: { title: "blacksad.UI.MesaDelCaso", icon: "fa-solid fa-folder-open", resizable: true },
    position: { width: 520, height: 680 },
    actions: {
      quitarEscena: () => game.settings.set(ID, "escena", { nombre: "", concepto: "", descriptores: [] }),
      nuevaEscena: PanelCaso.#nuevaEscena,
      nuevoVolumen: PanelCaso.#nuevoVolumen,
      darPunto: (ev, el) => actorDe(el.dataset.uuid)?.ganarSuperacion(),
      abrirFicha: (ev, el) => actorDe(el.dataset.uuid)?.sheet.render({ force: true }),
      empezarPersecucion: PanelCaso.#empezarPersecucion,
      acabarPersecucion: () => game.settings.set(ID, "persecucion", { activa: false }),
      distancia: PanelCaso.#distancia,
      perseguir: PanelCaso.#perseguir,
      empezarProlongada: PanelCaso.#empezarProlongada,
      acabarProlongada: () => game.settings.set(ID, "prolongada", { activa: false }),
      exito: PanelCaso.#exito,
      pedirTirada: PanelCaso.#pedirTirada,
      descansoGeneral: PanelCaso.#descansoGeneral
    }
  };

  static PARTS = { cuerpo: { template: `${RUTA}/templates/panel.hbs`, scrollable: [""] } };

  async _prepareContext() {
    const p = game.settings.get(ID, "persecucion");
    const x = game.settings.get(ID, "prolongada");
    const gm = game.user.isGM;
    const perseguidor = p.activa ? actorDe(p.perseguidor) : null;
    return {
      gm, escena: leerEscena(), descriptores: leerEscena().descriptores.join("\n"),
      persecucion: p.activa ? {
        ...p, perseguidor: perseguidor?.name ?? "—", perseguido: actorDe(p.perseguido)?.name ?? "—",
        tramos: BS.distancias.map((label, i) => ({ i, label, aqui: i === p.distancia, hueco: i < p.distancia })),
        final: { atrapado: tr("blacksad.UI.LoHaDetenido"), huido: tr("blacksad.UI.LeHaDadoEsquinazo") }[p.fin] ?? null,
        detener: p.distancia === 0, puede: !p.fin && perseguidor?.isOwner
      } : null,
      prolongada: x.activa ? { ...x, casillas: Array.from({ length: Math.min(200, x.meta) }, (_, i) => i < x.exitos), hecha: x.exitos >= x.meta, agotada: x.limite && x.intentos >= x.limite && x.exitos < x.meta } : null,
      reparto: game.actors.filter(a => a.type === "personaje" && a.hasPlayerOwner && (gm || a.isOwner)).map(a => ({
        uuid: a.uuid, nombre: a.name, img: a.img, s: a.system, salud: BS.salud[a.system.salud], mal: a.system.salud > 1 || a.system.incapacitado
      }))
    };
  }

  async _onRender(contexto, opciones) {
    await super._onRender(contexto, opciones);
    if (!game.user.isGM) return;
    this.element.querySelectorAll("[data-escena]").forEach(el => el.addEventListener("change", () => {
      const v = c => this.element.querySelector(`[data-escena="${c}"]`).value;
      game.settings.set(ID, "escena", { nombre: v("nombre").trim(), concepto: v("concepto").trim(), descriptores: lineas(v("descriptores")) });
    }));
    // La ventana conserva su elemento entre renderizados: un solo oyente.
    if (this.element.dataset.soltar) return;
    this.element.dataset.soltar = "1";
    this.element.addEventListener("dragover", ev => ev.preventDefault());
    this.element.addEventListener("drop", async ev => {
      const datos = foundry.applications.ux.TextEditor.implementation.getDragEventData(ev);
      const doc = datos?.type === "Actor" ? await fromUuid(datos.uuid) : null;
      if (doc?.type === "escenario") return ponerEnEscena(doc);
      if (doc) ui.notifications.info(tr("blacksad.UI.SueltaAquiUnEscenarioDelCompendio"));
    });
  }

  /** Entre escenas: descanso, fuera aspectos de la escena y de nuevo Instinto (36, 44). */
  static async #nuevaEscena() {
    if (!(await confirmar(tr("blacksad.UI.NuevaEscena"), tr("blacksad.UI.LosPersonajesRecuperanLaResistenciaSe")))) return;
    const actores = new Set([...game.actors.filter(a => a.type === "personaje"), ...(canvas.scene?.tokens.map(t => t.actor) ?? [])]);
    for (const a of actores) {
      if (!a || a.type === "escenario") continue;
      const temporales = a.items.filter(i => i.type === "aspecto" && i.system.duracion !== "permanente").map(i => i.id);
      if (temporales.length) await a.deleteEmbeddedDocuments("Item", temporales);
      await a.update({ "system.impulso": "", ...(a.esPrincipal ? { "system.instintoBloqueado": false } : {}) });
      await a.descansar();
    }
    return nota(null, tr("blacksad.UI.NuevaEscena"), `<p>${tr("blacksad.UI.TrasUnRespiroLosPersonajesRecuperan")}</p>`);
  }

  /** Cada volumen empieza con tanta Superación como Conciencia (35). */
  static async #nuevoVolumen() {
    const pj = game.actors.filter(a => a.type === "personaje" && a.hasPlayerOwner);
    const perdidos = pj.filter(a => a.system.conciencia === 0 && !a.system.creacion).map(a => a.name);
    const aviso = perdidos.length ? ` <strong>${perdidos.join(", ")}</strong> ${tr("blacksad.UI.PElVolumenConConciencia0", { p: perdidos.length > 1 ? "terminan" : "termina" })}` : "";
    if (!(await confirmar(tr("blacksad.UI.NuevoVolumen"), tr("blacksad.UI.LaSuperacionDeTodosVuelveA", { aviso })))) return;
    for (const a of pj) await a.update({ "system.superacion": a.system.conciencia, "system.redencionUsada": false });
    return nota(null, tr("blacksad.UI.NuevoVolumen"), `<p>${tr("blacksad.UI.LaSuperacionDeLosPersonajesVuelve")}</p>`, { pag: 35 });
  }

  static async #empezarPersecucion() {
    const a = canvas.tokens?.controlled[0]?.actor;
    const b = Array.from(game.user.targets)[0]?.actor;
    if (!a || !b || a === b) return ui.notifications.warn(tr("blacksad.UI.SeleccionaElTokenDelPerseguidorY"));
    const v = await DialogV2.wait({
      window: { title: tr("blacksad.UI.Persecucion") }, classes: ["blacksad", "bs-dialogo"], rejectClose: false,
      content: `<label class="bs-campo"><span>${tr("blacksad.UI.DistanciaInicial")}</span><select name="d">${BS.distancias.map((d, i) => `<option value="${i}" ${i === 2 ? "selected" : ""}>${d}</option>`).join("")}</select></label>
        <label class="bs-check"><input type="checkbox" name="vehiculo"> ${tr("blacksad.UI.EnVehiculo")}</label>`,
      buttons: [{ action: "ok", label: tr("blacksad.UI.Empezar"), default: true, callback: (ev, x) => ({ distancia: Number(x.form.elements.d.value), vehiculo: x.form.elements.vehiculo.checked }) }]
    });
    if (v && typeof v === "object") return game.settings.set(ID, "persecucion", { activa: true, perseguidor: a.uuid, perseguido: b.uuid, fin: null, ...v });
  }

  static #distancia(ev, el) {
    if (game.user.isGM) return game.settings.set(ID, "persecucion", { ...game.settings.get(ID, "persecucion"), distancia: Number(el.dataset.i), fin: null });
  }

  /** Tira el perseguidor; el perseguido responde desde el chat (48-49). */
  static async #perseguir() {
    const p = game.settings.get(ID, "persecucion");
    const a = actorDe(p.perseguidor);
    const b = actorDe(p.perseguido);
    const ficha = b?.getActiveTokens()[0];
    if (ficha) ficha.setTarget(true, { releaseOthers: true });
    const detener = p.distancia === 0;
    return abrirTirada(a, { modo: "enfrentamiento", caracteristica: detener && !p.vehiculo ? "fortaleza" : "reflejos", persecucion: { fase: detener ? "detener" : "correr" } });
  }

  static async #empezarProlongada() {
    const v = await DialogV2.wait({
      window: { title: tr("blacksad.UI.AccionProlongada") }, classes: ["blacksad", "bs-dialogo"], rejectClose: false,
      content: `<label class="bs-campo"><span>${tr("blacksad.UI.QueIntentan")}</span><input type="text" name="nombre" required autofocus></label>
        <div class="bs-fila"><label class="bs-campo"><span>${tr("blacksad.UI.ExitosNecesarios")}</span><input type="number" name="meta" value="5" min="1" max="30"></label>
        <label class="bs-campo"><span>${tr("blacksad.UI.LimiteDeIntentos")}</span><input type="number" name="limite" min="0" placeholder="${tr("blacksad.UI.SinLimite")}"></label></div>`,
      buttons: [{ action: "ok", label: tr("blacksad.UI.Empezar"), default: true, callback: (ev, x) => ({ nombre: x.form.elements.nombre.value.trim() || tr("blacksad.UI.AccionProlongada"), meta: Math.clamp(Number(x.form.elements.meta.value) || 1, 1, 30), limite: Number(x.form.elements.limite.value) || 0 }) }]
    });
    if (v && typeof v === "object") return game.settings.set(ID, "prolongada", { activa: true, exitos: 0, intentos: 0, ...v });
  }

  /** Pide la misma tirada a toda la mesa: cada jugador la hace desde el chat con su personaje. */
  static async #pedirTirada() {
    const op = (o, sel) => Object.entries(o).map(([k, v]) => `<option value="${k}" ${k === sel ? "selected" : ""}>${v}</option>`).join("");
    const v = await DialogV2.wait({
      window: { title: tr("blacksad.UI.PedirTiradaTitulo") }, classes: ["blacksad", "bs-dialogo"], position: { width: 420 }, rejectClose: false,
      content: `<div class="bs-fila"><label class="bs-campo"><span>${tr("blacksad.UI.Caracteristica")}</span><select name="caracteristica">${op(Object.fromEntries(Object.entries(BS.caracteristicas).map(([k, c]) => [k, c.label])), "intelecto")}</select></label>
        <label class="bs-campo"><span>${tr("blacksad.UI.Dificultad")}</span><select name="dificultad">${op(Object.fromEntries(BS.dificultades.map((d, i) => [i, `${i} · ${d}`])), "1")}</select></label></div>
        <label class="bs-campo"><span>${tr("blacksad.UI.PedidaMotivo")}</span><input type="text" name="asunto"></label>`,
      buttons: [{ action: "ok", label: tr("blacksad.UI.Pedir"), icon: "fa-solid fa-bullhorn", default: true, callback: (ev, b) => ({ caracteristica: b.form.elements.caracteristica.value, dificultad: Number(b.form.elements.dificultad.value), asunto: b.form.elements.asunto.value.trim() }) }]
    });
    if (!v || typeof v !== "object") return;
    const car = BS.caracteristicas[v.caracteristica].label;
    return nota(null, v.asunto || tr("blacksad.UI.PedidaTitulo"), `<p>${tr("blacksad.UI.PedidaCuerpo", { car, n: v.dificultad, dif: BS.dificultades[v.dificultad].toLowerCase() })}</p>`, { flags: { pedida: v }, botones: [{ bs: "pedida", texto: tr("blacksad.UI.TirarCar", { car }), para: "todos" }] });
  }

  /** Tras una escena de descanso, todo el reparto recupera Resistencia (46). */
  static async #descansoGeneral() {
    const cansados = game.users.filter(u => !u.isGM && u.character).map(u => u.character).filter(a => a.system.resistencia.value < a.system.resistencia.max);
    if (!cansados.length) return ui.notifications.info(tr("blacksad.UI.NadieQueDescansar"));
    for (const a of cansados) await a.descansar({ silencio: true });
    return nota(null, tr("blacksad.UI.DescansoGeneralHecho"), `<p>${tr("blacksad.UI.DescansoGeneralCuerpo", { nombres: cansados.map(a => foundry.utils.escapeHTML(a.name)).join(", ") })}</p>`, { pag: 46 });
  }

  static #exito(ev, el) {
    const p = game.settings.get(ID, "prolongada");
    const i = Number(el.dataset.i) + 1;
    if (game.user.isGM) return game.settings.set(ID, "prolongada", { ...p, exitos: i === p.exitos ? i - 1 : i });
  }
}

let panel = null;
export const abrirPanel = () => (panel ??= new PanelCaso()).render({ force: true });
export const refrescarPanel = () => { if (panel?.rendered) panel.render(); };
