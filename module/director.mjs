import { BS, ID, RUTA } from "./config.mjs";
import { abrirTirada, actorDe } from "./tirada.mjs";
import { nota } from "./tarjetas.mjs";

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
    window: { title: "Mesa del caso", icon: "fa-solid fa-folder-open", resizable: true },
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
      exito: PanelCaso.#exito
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
        final: { atrapado: "Lo ha detenido", huido: "Le ha dado esquinazo" }[p.fin] ?? null,
        detener: p.distancia === 0, puede: !p.fin && perseguidor?.isOwner
      } : null,
      prolongada: x.activa ? { ...x, casillas: Array.from({ length: x.meta }, (_, i) => i < x.exitos), hecha: x.exitos >= x.meta, agotada: x.limite && x.intentos >= x.limite && x.exitos < x.meta } : null,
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
      if (doc) ui.notifications.info("Suelta aquí un escenario del compendio.");
    });
  }

  /** Entre escenas: descanso, fuera aspectos de la escena y de nuevo Instinto (36, 44). */
  static async #nuevaEscena() {
    if (!(await confirmar("Nueva escena", "Los personajes recuperan la Resistencia, se borran los aspectos temporales de la escena y quien no podía usar Instinto vuelve a poder."))) return;
    const actores = new Set([...game.actors.filter(a => a.type === "personaje"), ...(canvas.scene?.tokens.map(t => t.actor) ?? [])]);
    for (const a of actores) {
      if (!a || a.type === "escenario") continue;
      const temporales = a.items.filter(i => i.type === "aspecto" && i.system.duracion !== "permanente").map(i => i.id);
      if (temporales.length) await a.deleteEmbeddedDocuments("Item", temporales);
      await a.update({ "system.impulso": "", ...(a.esPrincipal ? { "system.instintoBloqueado": false } : {}) });
      await a.descansar();
    }
    return nota(null, "Nueva escena", "<p>Tras un respiro, los personajes recuperan la Resistencia.</p>");
  }

  /** Cada volumen empieza con tanta Superación como Conciencia (35). */
  static async #nuevoVolumen() {
    const pj = game.actors.filter(a => a.type === "personaje" && a.hasPlayerOwner);
    const perdidos = pj.filter(a => a.system.conciencia === 0 && !a.system.creacion).map(a => a.name);
    const aviso = perdidos.length ? ` <strong>${perdidos.join(", ")}</strong> ${perdidos.length > 1 ? "terminan" : "termina"} el volumen con Conciencia 0 y deja de ser personaje jugador (pág. 33).` : "";
    if (!(await confirmar("Nuevo volumen", `La Superación de todos vuelve a ser igual a su Conciencia y podrán redimirse de nuevo.${aviso}`))) return;
    for (const a of pj) await a.update({ "system.superacion": a.system.conciencia, "system.redencionUsada": false });
    return nota(null, "Nuevo volumen", "<p>La Superación de los personajes vuelve a ser igual a su Conciencia.</p>", { pag: 35 });
  }

  static async #empezarPersecucion() {
    const a = canvas.tokens?.controlled[0]?.actor;
    const b = Array.from(game.user.targets)[0]?.actor;
    if (!a || !b || a === b) return ui.notifications.warn("Selecciona el token del perseguidor y marca como objetivo (tecla T) al perseguido.");
    const v = await DialogV2.wait({
      window: { title: "Persecución" }, classes: ["blacksad", "bs-dialogo"], rejectClose: false,
      content: `<label class="bs-campo"><span>Distancia inicial</span><select name="d">${BS.distancias.map((d, i) => `<option value="${i}" ${i === 2 ? "selected" : ""}>${d}</option>`).join("")}</select></label>
        <label class="bs-check"><input type="checkbox" name="vehiculo"> En vehículo</label>`,
      buttons: [{ action: "ok", label: "Empezar", default: true, callback: (ev, x) => ({ distancia: Number(x.form.elements.d.value), vehiculo: x.form.elements.vehiculo.checked }) }]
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
      window: { title: "Acción prolongada" }, classes: ["blacksad", "bs-dialogo"], rejectClose: false,
      content: `<label class="bs-campo"><span>¿Qué intentan?</span><input type="text" name="nombre" required autofocus></label>
        <div class="bs-fila"><label class="bs-campo"><span>Éxitos necesarios</span><input type="number" name="meta" value="5" min="1" max="30"></label>
        <label class="bs-campo"><span>Límite de intentos</span><input type="number" name="limite" min="0" placeholder="sin límite"></label></div>`,
      buttons: [{ action: "ok", label: "Empezar", default: true, callback: (ev, x) => ({ nombre: x.form.elements.nombre.value.trim() || "Acción prolongada", meta: Math.clamp(Number(x.form.elements.meta.value) || 1, 1, 30), limite: Number(x.form.elements.limite.value) || 0 }) }]
    });
    if (v && typeof v === "object") return game.settings.set(ID, "prolongada", { activa: true, exitos: 0, intentos: 0, ...v });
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
