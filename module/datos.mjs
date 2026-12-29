import { BS } from "./config.mjs";
import * as R from "./reglas.mjs";

const f = foundry.data.fields;
const n = (initial = 0, extra = {}) => new f.NumberField({ required: true, nullable: false, integer: true, min: 0, initial, ...extra });
const s = (initial = "", extra = {}) => new f.StringField({ required: true, initial, ...extra });
const b = (initial = false) => new f.BooleanField({ required: true, initial });
const html = () => new f.HTMLField({ required: true, initial: "" });
const opcion = (obj, initial) => s(initial, { choices: () => (Array.isArray(obj) ? obj : Object.keys(obj)) });

/* ---------------- Actores ---------------- */

class PersonajeBase extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      especie: s(), ocupacion: s(), condicion: s(),
      caracteristicas: new f.SchemaField(Object.fromEntries(Object.keys(BS.caracteristicas).map(c => [c, new f.SchemaField({ value: n(1, { min: 1, max: 5 }) })]))),
      proteccionNatural: n(0, { max: 2 }),
      // Sin valor guardado, la Resistencia está al máximo.
      resistencia: new f.SchemaField({ value: n(null, { nullable: true }), max: n(6) }),
      salud: n(0, { max: 4 }),
      heridas: new f.ArrayField(new f.SchemaField({ id: s(), grado: n(1, { min: 1, max: 4 }), atendida: b() })),
      impulso: s(),
      seduccion: new f.ObjectField(),
      creacion: b(true),
      historia: html()
    };
  }

  prepareDerivedData() {
    const c = Object.fromEntries(Object.entries(this.caracteristicas).map(([k, v]) => [k, v.value]));
    Object.assign(this, R.derivadas(c));
    if (this.impulso === "escurridizo") this.defensa += 2;
    this.resistencia.max = R.maxResistencia(this.aguante, this.salud);
    this.resistencia.value = Math.min(this.resistencia.value ?? this.resistencia.max, this.resistencia.max);
    this.fallosHeridas = R.fallosPorSalud(this.salud);
    this.incapacitado = this.salud >= 4 ? "moribundo" : this.resistencia.value <= 0 ? "inconsciente" : null;
  }

  /** Protección: cuenta solo la más alta (43). */
  get proteccion() {
    const puestas = (this.parent?.items ?? []).filter(i => i.type === "proteccion" && i.system.equipada).map(i => i.system.valor);
    return Math.max(this.proteccionNatural, 0, ...puestas);
  }
}

export class PersonajeData extends PersonajeBase {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      conciencia: n(6, { max: 10 }),
      superacion: n(6),
      instinto: n(2),
      instintoBloqueado: b(),
      redencionUsada: b()
    };
  }

  get moralidad() {
    return BS.moralidad.findIndex(([min]) => this.conciencia >= min);
  }
}

export class SecundarioData extends PersonajeBase {
  static defineSchema() {
    return { ...super.defineSchema(), especies: s() };
  }
}

export class EscenarioData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return { concepto: s(), volumen: s(), descriptores: new f.ArrayField(s()), descripcion: html() };
  }
}

/* ---------------- Objetos ---------------- */

const objeto = campos => class extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return { descripcion: html(), ...campos() };
  }
};

export const ITEMS = {
  rasgo: objeto(() => ({ caracteristica: opcion(BS.caracteristicas, "fortaleza"), valor: n(1, { min: 1, max: 3 }) })),
  hito: objeto(() => ({})),
  complicacion: objeto(() => ({ secuela: b() })),
  aspecto: objeto(() => ({
    signo: opcion(BS.signos, "positivo"), duracion: opcion(BS.duraciones, "escena"),
    // Penalización de «Intimidados»: fallos extra en la siguiente acción contra ese personaje (53).
    contra: s(), dificultad: n()
  })),
  arma: objeto(() => ({ base: opcion(["fortaleza", "fijo"], "fijo"), valor: n(6), alcance: opcion(BS.alcances, "inmediato") })),
  proteccion: objeto(() => ({ valor: n(1), equipada: b(true), cobertura: b() })),
  posesion: objeto(() => ({ cantidad: n(1) })),
  impulso: objeto(() => ({ clave: s() }))
};
