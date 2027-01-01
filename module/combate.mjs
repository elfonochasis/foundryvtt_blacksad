import { ID } from "./config.mjs";
import { nota } from "./tarjetas.mjs";
import { t as tr } from "./i18n.mjs";

/** Combate por páginas y viñetas (40-41): Iniciativa fija, adelantarse, retrasarse y sorpresa. */
export class BSCombat extends Combat {
  async rollInitiative(ids) {
    ids = typeof ids === "string" ? [ids] : Array.from(ids);
    const cambios = ids.map(id => this.combatants.get(id)).filter(c => c?.isOwner && c.actor?.system.iniciativa !== undefined)
      .map(c => ({ _id: c.id, initiative: c.actor.system.iniciativa }));
    if (cambios.length) await this.updateEmbeddedDocuments("Combatant", cambios);
    return this;
  }

  /**
   * Clave de orden: Iniciativa, principales antes que secundarios (41), id y posición.
   * Quien se adelanta o retrasa toma en esta página la clave de otro, con una posición justo delante o detrás.
   */
  static #clave(c) {
    const p = c.getFlag(ID, "orden");
    return p?.pagina === c.parent?.round ? p.clave : [c.initiative ?? -1000, c.actor?.type === "personaje" ? 1 : 0, c.id, 0];
  }

  _sortCombatants(a, b) {
    const [x, y] = [BSCombat.#clave(a), BSCombat.#clave(b)];
    return y[0] - x[0] || y[1] - x[1] || (x[2] === y[2] ? x[3] - y[3] : x[2] > y[2] ? 1 : -1);
  }

  // El orden se restablece en cada página.
  _onUpdate(cambios, opciones, usuarioId) {
    if ("round" in cambios) this.setupTurns();
    super._onUpdate(cambios, opciones, usuarioId);
  }

  async startCombat() {
    await this.rollInitiative(this.combatants.filter(c => c.initiative === null).map(c => c.id));
    await super.startCombat();
    return this.#saltarSorprendidos();
  }

  async nextTurn() {
    await super.nextTurn();
    return this.#saltarSorprendidos();
  }

  /** En la página de sorpresa, los sorprendidos no tienen viñeta. */
  async #saltarSorprendidos() {
    if (this.round === 1 && this.combatant?.getFlag(ID, "sorprendido") && this.turns.some(t => !t.getFlag(ID, "sorprendido"))) return this.nextTurn();
    return this;
  }

  /** Coloca a alguien entre `referencia` y `vecino`; `lado` es −1 delante de la referencia y 1 detrás. */
  #colocar(combatiente, referencia, vecino, lado) {
    const clave = [...BSCombat.#clave(referencia)];
    const v = vecino ? BSCombat.#clave(vecino) : null;
    clave[3] = v?.[2] === clave[2] ? (clave[3] + v[3]) / 2 : clave[3] + lado;
    return combatiente.setFlag(ID, "orden", { pagina: this.round, clave });
  }

  /** Adelantarse: 1 punto de Superación para actuar ahora mismo (34, 41). */
  async adelantar(combatiente) {
    const i = this.turns.findIndex(t => t.id === combatiente.id);
    if (!this.started || i <= this.turn) return ui.notifications.warn(tr("blacksad.UI.SoloPuedeAdelantarseQuienAunNo"));
    if (!(await combatiente.actor?.gastarSuperacion())) return;
    await this.#colocar(combatiente, this.combatant, this.turns[this.turn - 1], -1);
    return nota(combatiente.actor, tr("blacksad.UI.SeAdelanta"), `<p>${tr("blacksad.UI.NameGasta1PuntoDeSuperacion", { name: combatiente.name })}</p>`);
  }

  /** Retrasarse no cuesta nada: actúa después de la viñeta siguiente. */
  async retrasar(combatiente) {
    if (this.combatant?.id !== combatiente.id) return ui.notifications.warn(tr("blacksad.UI.SoloPuedesRetrasarteDuranteTuVineta"));
    const siguiente = this.turns[this.turn + 1];
    if (!siguiente) return ui.notifications.warn(tr("blacksad.UI.YaEsLaUltimaVinetaDe"));
    return this.#colocar(combatiente, siguiente, this.turns[this.turn + 2], 1);
  }
}

/** Botones de página y viñeta en el rastreador de combate. */
export function vestirRastreador(app, html) {
  const combate = app.viewed;
  if (!combate) return;
  for (const li of html.querySelectorAll("[data-combatant-id]")) {
    const c = combate.combatants.get(li.dataset.combatantId);
    const controles = li.querySelector(".combatant-controls");
    if (!c || !controles) continue;
    const boton = (icono, texto, activo, accion) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `inline-control combatant-control icon fa-solid ${icono}${activo ? " active" : ""}`;
      b.dataset.tooltip = texto;
      b.setAttribute("aria-label", texto);
      b.addEventListener("click", ev => { ev.preventDefault(); ev.stopPropagation(); accion(); });
      controles.prepend(b);
    };
    if (c.isOwner && combate.started) {
      if (combate.combatant?.id === c.id) boton("fa-hourglass-half", "Retrasarse", false, () => combate.retrasar(c));
      else if (combate.turns.findIndex(t => t.id === c.id) > combate.turn) boton("fa-forward-step", tr("blacksad.UI.Adelantarse1Superacion"), false, () => combate.adelantar(c));
    }
    if (game.user.isGM && combate.round <= 1) {
      const s = !!c.getFlag(ID, "sorprendido");
      boton("fa-eye-slash", s ? tr("blacksad.UI.SorprendidoSinVinetaEnLaPrimera") : tr("blacksad.UI.MarcarComoSorprendido"), s, () => c.setFlag(ID, "sorprendido", !s));
    }
  }
}
