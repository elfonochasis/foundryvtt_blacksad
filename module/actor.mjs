import { BS, ID, icono } from "./config.mjs";
import * as R from "./reglas.mjs";
import { nota, tarjetaDano } from "./tarjetas.mjs";
import { t } from "./i18n.mjs";

const ICONOS_ITEM = { arma: "arma-revolver", proteccion: "prot-chaqueta", posesion: "posesion", hito: "hito", complicacion: "complicacion", impulso: "impulso", aspecto: "aspecto-positivo", rasgo: "rasgo-fortaleza" };

export class BSItem extends Item {
  static getDefaultArtwork(datos) {
    return { img: icono(ICONOS_ITEM[datos.type] ?? "posesion") };
  }
}

export class BSActor extends Actor {
  static getDefaultArtwork(datos) {
    const img = icono(`act-${datos.type ?? "personaje"}`);
    return { img, texture: { src: img } };
  }

  get esPrincipal() {
    return this.type === "personaje";
  }

  /** Concepto en una frase, para el chat y los listados. */
  get concepto() {
    const { especie, ocupacion, condicion } = this.system;
    return [especie, ocupacion, condicion].filter(Boolean).join(" · ");
  }

  async _preCreate(datos, opciones, usuario) {
    if (await super._preCreate(datos, opciones, usuario) === false) return false;
    if (datos.prototypeToken) return;
    const principal = this.type === "personaje";
    this.updateSource({
      prototypeToken: {
        actorLink: this.type !== "secundario",
        disposition: principal ? 1 : 0,
        sight: { enabled: principal },
        displayName: 20, displayBars: principal ? 30 : 40,
        bar1: { attribute: this.type === "escenario" ? null : "resistencia" },
        bar2: { attribute: principal ? "superacion" : null }
      }
    });
    if (this.type === "secundario" && datos.system?.creacion === undefined) this.updateSource({ "system.creacion": false });
  }

  _onUpdate(cambios, opciones, usuarioId) {
    super._onUpdate(cambios, opciones, usuarioId);
    if (game.userId !== usuarioId || this.type === "escenario") return;
    if (!foundry.utils.hasProperty(cambios, "system.resistencia") && !foundry.utils.hasProperty(cambios, "system.salud")) return;
    const caido = this.system.resistencia.value <= 0;
    if (caido !== this.statuses.has("unconscious")) this.toggleStatusEffect("unconscious", { active: caido });
  }

  /* -------- Aspectos (37-39) -------- */

  /** Aspectos propios que pueden activarse. */
  get aspectos() {
    const s = this.system;
    const lista = [[t("blacksad.UI.Especie"), s.especie], [t("blacksad.UI.Ocupacion"), s.ocupacion], [t("blacksad.UI.Condicion"), s.condicion]]
      .filter(([, v]) => v).map(([tipo, nombre]) => ({ tipo, nombre }));
    const tipos = { rasgo: t("blacksad.UI.Rasgo"), hito: t("blacksad.UI.Hito"), complicacion: t("blacksad.UI.Complicacion"), aspecto: t("blacksad.UI.Temporal") };
    for (const i of this.items) if (tipos[i.type]) lista.push({ tipo: tipos[i.type], nombre: i.name, id: i.id, signo: i.system.signo });
    return lista;
  }

  /** Paga Superación. Los secundarios no llevan la cuenta (35). */
  async gastarSuperacion(cantidad = 1) {
    if (!this.esPrincipal) return true;
    if (this.system.superacion < cantidad) {
      ui.notifications.warn(t("blacksad.UI.NameNoTieneSuficientesPuntosDe", { name: this.name }));
      return false;
    }
    await this.update({ "system.superacion": this.system.superacion - cantidad });
    return true;
  }

  async ganarSuperacion(cantidad = 1) {
    if (this.esPrincipal) await this.update({ "system.superacion": this.system.superacion + cantidad });
  }

  /** Un aspecto de «siguiente acción» se agota al activarlo (23). */
  async consumirAspecto(id) {
    const item = this.items.get(id);
    if (item?.type === "aspecto" && item.system.duracion === "siguiente") await item.delete();
  }

  /** Perder Conciencia arrastra un punto de Superación (34). */
  async perderConciencia() {
    if (!this.esPrincipal) return;
    const { conciencia, superacion } = this.system;
    if (conciencia <= 0) return;
    await this.update({ "system.conciencia": conciencia - 1, "system.superacion": Math.max(0, superacion - 1) });
    if (conciencia === 1) await nota(this, t("blacksad.UI.TocaFondo"), `<p>${t("blacksad.UI.LaConcienciaDeNameHaLlegado", { name: this.name })}</p>`, { pag: 33 });
  }

  /* -------- Creación (11-18) -------- */

  /** Pasos pendientes de la creación, o null si ya terminó. */
  get estadoCreacion() {
    if (this.type !== "personaje" || !this.system.creacion) return null;
    const c = this.system.caracteristicas;
    const total = Object.values(c).reduce((a, v) => a + v.value, 0);
    const pasos = [
      { texto: t("blacksad.UI.Concepto"), hecho: !!(this.system.especie && this.system.ocupacion && this.system.condicion), detalle: t("blacksad.UI.EspecieOcupacionYCondicion") },
      { texto: t("blacksad.UI.Caracteristicas"), hecho: total === R.LIMITE_CARACTERISTICAS, detalle: t("blacksad.UI.TotalDeLimiteCaracteristicasPuntos", { total, LIMITE_CARACTERISTICAS: R.LIMITE_CARACTERISTICAS }) }
    ];
    const pend = [];
    for (const [k, v] of Object.entries(c)) {
      const rasgos = this.items.filter(i => i.type === "rasgo" && i.system.caracteristica === k);
      const gasto = rasgos.reduce((a, i) => a + i.system.valor, 0) + (k === "fortaleza" ? this.system.proteccionNatural : 0);
      if (gasto !== v.value) pend.push(`${BS.caracteristicas[k].label} ${gasto}/${v.value}`);
      else if (rasgos.length > R.LIMITE_RASGO) pend.push(t("blacksad.UI.LabelMaximoLimiteRasgoRasgos", { label: BS.caracteristicas[k].label, LIMITE_RASGO: R.LIMITE_RASGO }));
    }
    pasos.push({ texto: t("blacksad.UI.Rasgos"), hecho: !pend.length, detalle: pend.join(", ") || "repartidos" });
    const hitos = this.items.filter(i => i.type === "hito").length;
    pasos.push({ texto: t("blacksad.UI.Hitos"), hecho: hitos === 4, detalle: t("blacksad.UI.HitosDe4", { hitos }) });
    pasos.push({ texto: t("blacksad.UI.Complicacion"), hecho: this.items.some(i => i.type === "complicacion"), detalle: "una" });
    return { pasos, completo: pasos.every(p => p.hecho) };
  }

  /** Puntuaciones iniciales; `cambio` pasa puntos de Conciencia a Instinto (−1 a 2) (17-18). */
  async terminarCreacion(cambio = 0) {
    const c = this.system.caracteristicas;
    const conciencia = Math.max(0, c.voluntad.value + c.intelecto.value - cambio);
    await this.update({ system: { creacion: false, conciencia, superacion: conciencia, instinto: 2 + cambio, resistencia: { value: null }, salud: 0, heridas: [] } });
  }

  /* -------- Salud (44-47) -------- */

  /**
   * Aplica daño: resta la Protección, baja la Resistencia y calcula la herida.
   * @param {number} bruto  Daño antes de protecciones.
   */
  async recibirDano(bruto, { proteccion = this.system.proteccion, reduccion = 0, origen = "", atacante = null, tirada = null } = {}) {
    const s = this.system;
    const dano = Math.max(0, bruto - proteccion - reduccion);
    const grado = R.gravedad(dano, s.aguante);
    const antes = s.resistencia.value;
    const restante = Math.max(0, antes - dano);
    const cambios = { "system.resistencia.value": restante };
    const herida = grado ? { id: foundry.utils.randomID(), grado, atendida: false } : null;
    if (herida) {
      const salud = Math.min(4, s.salud + grado);
      cambios["system.salud"] = salud;
      cambios["system.heridas"] = [...s.toObject().heridas, herida];
      cambios["system.resistencia.value"] = Math.min(restante, R.maxResistencia(s.aguante, salud));
    }
    if (reduccion && s.impulso === "dureza") cambios["system.impulso"] = "";
    await this.update(cambios);
    return tarjetaDano(this, { bruto, proteccion, reduccion, dano, grado, herida: herida?.id ?? null, restante, origen, atacante, tirada, antes: { resistencia: antes } });
  }

  /** Vuelta atrás de un daño aplicado por error: devuelve la Resistencia y quita la herida que causó, con el grado que tenga ahora. */
  async deshacerDano(d) {
    const s = this.system;
    const heridas = s.toObject().heridas;
    const h = heridas.find(x => x.id === d.herida);
    const salud = Math.max(0, s.salud - (h?.grado ?? 0));
    return this.update({
      "system.heridas": heridas.filter(x => x !== h), "system.salud": salud,
      "system.resistencia.value": Math.min(Math.max(s.resistencia.value, d.antes?.resistencia ?? s.resistencia.value), R.maxResistencia(s.aguante, salud))
    });
  }

  /** «No es tan grave como parece»: un nivel menos de herida por punto de Superación (34, 46). */
  async reducirHerida(id, restante) {
    const heridas = this.system.toObject().heridas;
    const h = heridas.find(x => x.id === id);
    if (!h || !(await this.gastarSuperacion())) return null;
    await this.#bajarHerida(heridas, h, restante);
    return h.grado;
  }

  async #bajarHerida(heridas, h, restante = null) {
    h.grado--;
    const salud = Math.max(0, this.system.salud - 1);
    const cambios = { "system.salud": salud, "system.heridas": heridas.filter(x => x.grado > 0) };
    if (restante !== null) cambios["system.resistencia.value"] = Math.min(restante, R.maxResistencia(this.system.aguante, salud));
    return this.update(cambios);
  }

  /** Primeros auxilios: una sola vez por herida (46). */
  async atenderHerida(id, exito) {
    const heridas = this.system.toObject().heridas;
    const h = heridas.find(x => x.id === id);
    if (!h || h.atendida) return;
    const eraMoribundo = this.system.salud >= 4;
    h.atendida = true;
    if (exito) await this.#bajarHerida(heridas, h);
    else await this.update({ "system.heridas": heridas });
    if (exito && eraMoribundo) await nota(this, "Secuelas", `<p>${t("blacksad.UI.NameVuelveDelFiloDeLa", { name: this.name })}</p>`, { pag: 46 });
  }

  async mejorarSalud() {
    const salud = Math.max(0, this.system.salud - 1);
    await this.update({ "system.salud": salud, ...(salud ? {} : { "system.heridas": [] }) });
  }

  descansar() {
    return this.update({ "system.resistencia.value": R.maxResistencia(this.system.aguante, this.system.salud) });
  }

  /** «Fuerzas de flaqueza»: recupera la mitad de lo perdido (34, 44). */
  async sacarFuerzas() {
    const { value, max } = this.system.resistencia;
    if (value >= max) return ui.notifications.info(t("blacksad.UI.LaResistenciaYaEstaAlMaximo"));
    if (!(await this.gastarSuperacion())) return;
    const gana = Math.ceil((max - value) / 2);
    await this.update({ "system.resistencia.value": value + gana });
    return nota(this, t("blacksad.UI.FuerzasDeFlaqueza"), `<p>${t("blacksad.UI.Gasta1PuntoDeSuperacionY")} <strong>${gana}</strong> ${t("blacksad.UI.DeResistenciaGanaMax", { gana: value + gana, max })}</p>`);
  }

  /* -------- Instinto (35-37) -------- */

  async activarImpulso(item) {
    const s = this.system;
    if (this.esPrincipal) {
      if (s.instintoBloqueado) return ui.notifications.warn(t("blacksad.UI.SuLadoRacionalSeHaImpuesto2"));
      if (s.impulso) return ui.notifications.warn(t("blacksad.UI.SoloPuedeActivarseUnImpulsoPor"));
      if (s.instinto < 1) return ui.notifications.warn(t("blacksad.UI.NameNoTienePuntosDeInstinto", { name: this.name }));
    }
    await this.update({ "system.impulso": item.system.clave || item.name, ...(this.esPrincipal ? { "system.instinto": s.instinto - 1 } : {}) });
    return nota(this, t("blacksad.UI.ImpulsoName", { name: item.name }), item.system.descripcion, { clase: "impulso" });
  }
}
