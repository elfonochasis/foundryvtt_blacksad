import { t } from "./i18n.mjs";
/**
 * Reglas de Blacksad sin dependencias de Foundry (se prueban con `npm test`).
 * Entre paréntesis, la página del manual.
 */

export const LIMITE_RASGO = 3;

/** Dados de una tirada: mínimo seis, completando con complementarios (22). */
export function componerReserva(puntuacion, tension = 0) {
  const accion = Math.max(0, puntuacion);
  return { accion, tension, complementario: Math.max(0, 6 - accion - tension) };
}

/** Cara visible de un dado, con los puntos de rasgo ya movidos. */
export const cara = d => d.valor + (d.mov ?? 0);

/** Éxitos de un dado (21-22). Con un aspecto positivo activado, todos los 6 cuentan doble (38). */
function exitosDado(d, seisDoble) {
  const v = cara(d);
  if (d.tipo === "complementario") return v === 6 ? (seisDoble ? 2 : 1) : 0;
  if (v < 4) return 0;
  return v === 6 && (d.tipo === "tension" || seisDoble) ? 2 : 1;
}

/** ¿Es un fallo? Los 1 de acción solo cuentan si se activó un aspecto en contra (38-39). */
function esFallo(d, unoFalla) {
  return cara(d) === 1 && (d.tipo !== "accion" || unoFalla);
}

const PRIORIDAD = { accion: 0, tension: 1, complementario: 2 };

/**
 * Cuenta éxitos y fallos. Cada fallo cancela un dado: primero los de acción, luego los de
 * tensión y por último los complementarios, y siempre antes los resultados altos (21-23).
 * @returns {{dados: object[], exitos: number, fallos: number, balance: number}}
 */
export function evaluar({ dados, fallos = 0, autos = 0, seisDoble = false, unoFalla = false }) {
  const vista = dados.map(d => ({ ...d, cara: cara(d), exitos: exitosDado(d, seisDoble), fallo: esFallo(d, unoFalla), cancelado: false }));
  // Los éxitos automáticos compensan primero la dificultad (52).
  const compensado = Math.min(autos, fallos);
  let restanAutos = autos - compensado;
  let restanFallos = fallos - compensado + vista.filter(d => d.fallo).length;
  const totalFallos = restanFallos;
  const orden = vista.filter(d => d.exitos).sort((a, b) => PRIORIDAD[a.tipo] - PRIORIDAD[b.tipo] || b.cara - a.cara);
  for (const d of orden) {
    if (!restanFallos) break;
    d.cancelado = true;
    restanFallos--;
  }
  const c = Math.min(restanAutos, restanFallos);
  restanAutos -= c;
  restanFallos -= c;
  const exitos = restanAutos + orden.reduce((n, d) => n + (d.cancelado ? 0 : d.exitos), 0);
  return { dados: vista, exitos, fallos: totalFallos, autos: restanAutos, balance: exitos - restanFallos };
}

/** ¿Puede moverse este dado con un rasgo? Los 1 de complementarios y tensión no (22). */
export function puedeMover(d, sentido) {
  if (d.tipo !== "accion" && d.valor === 1) return false;
  const v = cara(d) + sentido;
  return v >= 1 && v <= 6;
}

/** Los dados de tensión no se repiten, y los demás solo una vez (22). */
export const puedeRepetir = d => d.tipo !== "tension" && !d.repetido;

export const puntosMovidos = dados => dados.reduce((n, d) => n + Math.abs(d.mov ?? 0), 0);

/** Reparto de los puntos de rasgo que deja el mejor balance (el peor si se quiere fallar). */
export function mejorReparto(tirada, puntos, sentido = 1) {
  const base = tirada.dados.map(d => ({ ...d, mov: 0 }));
  let mejor = { dados: base, nota: evaluar({ ...tirada, dados: base }).balance * sentido, gasto: 0 };
  const probar = (i, quedan, dados) => {
    if (i === dados.length) {
      const nota = evaluar({ ...tirada, dados }).balance * sentido;
      const gasto = puntos - quedan;
      if (nota > mejor.nota || (nota === mejor.nota && gasto < mejor.gasto)) mejor = { dados: dados.map(d => ({ ...d })), nota, gasto };
      return;
    }
    probar(i + 1, quedan, dados);
    for (let n = 1; n <= quedan; n++) {
      const previo = { ...dados[i], mov: (n - 1) * sentido };
      if (!puedeMover(previo, sentido)) break;
      const copia = dados.slice();
      copia[i] = { ...dados[i], mov: n * sentido };
      probar(i + 1, quedan - n, copia);
    }
  };
  probar(0, puntos, base);
  return mejor.dados;
}

/** Resultado de un desafío según el balance (23). */
export function resultadoDesafio(b) {
  if (b <= -2) return { clave: "noAdemas", texto: t("blacksad.UI.NoYAdemas"), aspecto: "negativo", duracion: "escena" };
  if (b === -1) return { clave: "no", texto: t("blacksad.UI.No") };
  if (b === 0) return { clave: "noPero", texto: t("blacksad.UI.NoPero"), aspecto: "positivo", duracion: "siguiente" };
  if (b === 1) return { clave: "siPero", texto: t("blacksad.UI.SiPero"), aspecto: "negativo", duracion: "siguiente" };
  if (b === 2) return { clave: "si", texto: t("blacksad.UI.Si") };
  return { clave: "siAdemas", texto: t("blacksad.UI.SiYAdemas"), aspecto: "positivo", duracion: "escena" };
}

/** Resultado de un enfrentamiento según la diferencia de éxitos (25). */
export function resultadoEnfrentamiento(diferencia) {
  const n = Math.abs(diferencia);
  if (n === 0) return { clave: "empate", texto: t("blacksad.UI.Empate") };
  if (n === 1) return { clave: "victoriaPero", texto: t("blacksad.UI.VictoriaPero"), ganador: "negativo", perdedor: "positivo", duracion: "siguiente" };
  if (n === 2) return { clave: "victoria", texto: t("blacksad.UI.Victoria") };
  return { clave: "victoriaAdemas", texto: t("blacksad.UI.VictoriaYAdemas"), ganador: "positivo", perdedor: "negativo", duracion: "escena" };
}

/** Algún 1 o 6 en los dados de tensión cuesta un punto de Conciencia, y solo uno (31). */
export const tensionPasaFactura = dados => dados.some(d => d.tipo === "tension" && [1, 6].includes(cara(d)));

export const complementarioFalla = dados => dados.some(d => d.tipo === "complementario" && cara(d) === 1);

/**
 * Daño de un ataque: cada éxito que queda en pie hace el daño del arma (42).
 * Con `complementariosA1`, los éxitos de los dados complementarios hacen un solo punto (36, Furia).
 */
export function danoAtaque(tirada, base, { complementariosA1 = false } = {}) {
  const r = evaluar(tirada);
  if (r.balance <= 0) return 0;
  return r.autos * base + r.dados.reduce((n, d) => n + (d.cancelado ? 0 : d.exitos * (complementariosA1 && d.tipo === "complementario" ? 1 : base)), 0);
}

/** Niveles de salud que cuesta un daño: uno por cada vez que alcanza el Aguante, hasta cuatro (45). */
export const gravedad = (dano, aguante) => aguante > 0 ? Math.min(4, Math.floor(dano / aguante)) : 4;

/** Fallos automáticos por nivel de salud (45). */
export const fallosPorSalud = salud => [0, 0, 1, 2, 2][salud] ?? 0;

/** Máximo de Resistencia por nivel de salud (45). */
export const maxResistencia = (aguante, salud) => aguante * ([3, 3, 2, 1, 1][salud] ?? 1);

export const LIMITE_CARACTERISTICAS = 12;

export function derivadas({ fortaleza, reflejos, voluntad, intelecto }) {
  return { iniciativa: reflejos + intelecto, defensa: Math.ceil(reflejos / 2), aguante: fortaleza + voluntad };
}

/** Categoría de alcance de una distancia en metros (42), o null si pasa de 200 m. */
export function alcanceDeDistancia(m) {
  if (m < 3) return "inmediato";
  if (m <= 20) return "corto";
  if (m <= 50) return "medio";
  if (m <= 200) return "largo";
  return null;
}

/** Dificultad de intimidar: parte de 1 y se queda entre 0 y 4 (52-53). */
export const dificultadIntimidar = mods => Math.max(0, Math.min(4, 1 + mods.reduce((a, b) => a + b, 0)));

/**
 * Persecución (48-49). Distancias: 0 corta, 1 media, 2 larga, 3 muy larga.
 * @returns {{distancia: number, fin: null|"atrapado"|"huido"}}
 */
export function avanzarPersecucion(distancia, ganaPerseguidor, detener = false) {
  if (detener) return ganaPerseguidor ? { distancia: 0, fin: "atrapado" } : { distancia: 1, fin: null };
  if (ganaPerseguidor) return { distancia: Math.max(0, distancia - 1), fin: null };
  return distancia >= 3 ? { distancia: 3, fin: "huido" } : { distancia: distancia + 1, fin: null };
}
