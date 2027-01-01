import { BS, ID, MODOS } from "./config.mjs";
import * as R from "./reglas.mjs";
import { aplicarModo, modoActual, normalizarModo, opcionesDeModo, visibilidadDados } from "./modos.mjs";
import { nota, pintar, repintarDano } from "./tarjetas.mjs";
import { leerEscena } from "./director.mjs";
import { t as tr, registraDatos } from "./i18n.mjs";

const { DialogV2 } = foundry.applications.api;
const CLASES = ["blacksad", "bs-dialogo"];
const esGMActivo = () => game.user === game.users.activeGM;
/** Lo que afecta a un personaje ajeno lo aplica el director: sin él conectado, mejor avisar. */
const hayDirector = () => {
  if (game.users.activeGM) return true;
  ui.notifications.warn(tr("blacksad.UI.HaceFaltaQueElDirectorDe"));
  return false;
};

/** Actor a partir de un uuid de actor o de token. */
export function actorDe(uuid) {
  const d = uuid ? fromUuidSync(uuid) : null;
  return d?.actor ?? (d instanceof Actor ? d : null);
}

export const tiradaDe = mensaje => mensaje?.getFlag(ID, "tirada");
const copia = t => foundry.utils.deepClone(t);

const nombreCaracteristica = c => c === "conciencia" ? "Conciencia" : BS.caracteristicas[c]?.label;
const puntuacionDe = (actor, c) => c === "conciencia" ? actor.system.conciencia ?? 0 : actor.system.caracteristicas[c].value;

/** Personajes que suman en una acción conjunta: tokens elegidos con al menos la mitad de la puntuación (28). */
function ayudantes(actor, caracteristica) {
  if (caracteristica === "conciencia") return 0;
  const propio = puntuacionDe(actor, caracteristica);
  return (canvas.tokens?.controlled ?? []).filter(t => t.actor && t.actor !== actor && t.actor.system.caracteristicas && puntuacionDe(t.actor, caracteristica) <= propio && puntuacionDe(t.actor, caracteristica) * 2 >= propio).length;
}

/** Alcance entre el token del actor y su objetivo, medido en la escena. */
function medirAlcance(actor, objetivo) {
  const origen = actor.getActiveTokens()[0];
  if (!origen || !objetivo) return "inmediato";
  const m = canvas.grid.measurePath([origen.center, objetivo.center]).distance;
  // Dos fichas en casillas contiguas se tocan, mida lo que mida la casilla.
  if (m <= canvas.grid.distance * 1.5) return "inmediato";
  const alcance = R.alcanceDeDistancia(m);
  if (!alcance) ui.notifications.warn(tr("blacksad.UI.ElBlancoEstaAMasDe"));
  return alcance ?? "largo";
}

/* ============================================ */
/*  Diálogo                                      */
/* ============================================ */

/**
 * Abre el diálogo de tirada y lanza los dados.
 * @param {object} o
 * @param {string} o.modo            Clave de MODOS.
 * @param {string} [o.caracteristica]
 * @param {string} [o.rasgo]         Id del rasgo preseleccionado.
 * @param {Item}   [o.arma]
 * @param {ChatMessage} [o.contra]   Tirada a la que se responde.
 * @param {{fase: string}} [o.persecucion]  Tirada del perseguidor en una persecución.
 * @param {boolean} [o.rapido]       Tira sin diálogo, a dificultad fácil.
 */
export async function abrirTirada(actor, { modo = "desafio", caracteristica, rasgo = "", arma = null, contra = null, rapido = false, persecucion = null, dificultad = null, asunto = "" } = {}) {
  const s = actor.system;
  if (s.incapacitado && modo !== "redencion") return ui.notifications.warn(tr("blacksad.UI.NameEstaIncapacitadoYNoPuede", { name: actor.name, incapacitado: s.incapacitado }));
  if (modo === "instinto" && s.conciencia > 6 && !game.user.isGM) return ui.notifications.warn(tr("blacksad.UI.ConConciencia7OMasNo"));
  if (modo === "redencion" && s.redencionUsada) return ui.notifications.warn(tr("blacksad.UI.SoloPuedeRedimirseUnaVezPor"));
  if (modo === "recuperacion" && !BS.recuperacion[s.salud]) return ui.notifications.info(s.salud ? tr("blacksad.UI.SoloLosPrimerosAuxiliosSacanA") : tr("blacksad.UI.NameEstaSano", { name: actor.name }));

  const def = MODOS[modo];
  const ficha = Array.from(game.user.targets)[0] ?? null;
  const objetivo = contra ? actorDe(tiradaDe(contra).actor.uuid) : ficha?.actor ?? null;
  if (modo === "auxilios" && !objetivo?.system.heridas?.some(h => !h.atendida)) return ui.notifications.warn(tr("blacksad.UI.MarcaComoObjetivoTeclaTA"));

  const car = def.fija ?? caracteristica ?? (contra ? tiradaDe(contra).caracteristica : "intelecto");
  const medido = modo === "ataque" ? medirAlcance(actor, ficha) : null;
  const amedrentado = objetivo ? actor.items.find(i => i.type === "aspecto" && i.system.dificultad && i.system.contra === objetivo.uuid) : null;
  const herida = modo === "auxilios" ? objetivo.system.heridas.filter(h => !h.atendida).at(-1) : null;
  const influjo = modo === "seduccion" && objetivo ? s.seduccion?.[objetivo.id] ?? {} : {};
  const impulso = { intimidacion: "amenazador", seduccion: "embelesar" }[modo] === s.impulso && s.impulso;
  if (impulso && objetivo && !objetivo.esPrincipal) {
    await actor.update({ "system.impulso": "" });
    return nota(actor, def.titulo, `<p>${tr("blacksad.UI.NameSeDejaLlevarPorSu", { name: actor.name, name2: objetivo.name })}</p>`, { pag: 37 });
  }

  const recuperacion = modo === "recuperacion" ? BS.recuperacion[s.salud] : null;
  const marcas = new Set(objetivo && modo === "intimidacion" ? [
    s.caracteristicas.fortaleza.value - objetivo.system.caracteristicas.fortaleza.value >= 2 && "superior",
    objetivo.system.caracteristicas.fortaleza.value - s.caracteristicas.fortaleza.value >= 2 && "inferior"
  ].filter(Boolean) : []);

  const datos = {
    modo, def, actor, objetivo, arma, contra: !!contra, recuperacion,
    caracteristica: car, fija: !!def.fija,
    caracteristicas: Object.entries(BS.caracteristicas).map(([k, v]) => ({ k, label: v.label, valor: s.caracteristicas[k].value, sel: k === car })),
    nombreCaracteristica: nombreCaracteristica(car), puntuacion: puntuacionDe(actor, car),
    grupos: Object.entries(BS.caracteristicas).map(([k, v]) => ({
      label: v.label, rasgos: actor.items.filter(i => i.type === "rasgo" && i.system.caracteristica === k).map(i => ({ id: i.id, nombre: i.name, valor: i.system.valor, sel: i.id === rasgo }))
    })).filter(g => g.rasgos.length),
    dificultades: listaDificultades(modo),
    dificultad: dificultad ?? (herida ? herida.grado - 1 : recuperacion?.dificultad ?? (modo === "redencion" ? 2 : modo === "peligro" ? 1 : 0)),
    dificultadLibre: !["ataque", "respuesta", "intimidacion"].includes(modo),
    conTension: !["redencion", "recuperacion", "instinto", "tentacion"].includes(modo),
    encrucijadas: BS.encrucijadas.map((label, i) => ({ i, label })),
    alcances: Object.entries(BS.alcances).map(([k, v]) => ({ k, ...v, sel: k === medido })),
    defensa: modo === "ataque" ? objetivo?.system.defensa ?? 0 : null,
    danoArma: arma ? (arma.system.base === "fortaleza" ? s.caracteristicas.fortaleza.value + arma.system.valor : arma.system.valor) : s.caracteristicas.fortaleza.value,
    intimidar: BS.intimidar.map(m => ({ ...m, sel: marcas.has(m.clave) })),
    peligros: Object.entries(BS.peligros).map(([k, p]) => ({ k, label: p.label, grados: p.grados.map((g, i) => ({ v: `${k}.${i}`, g, dano: BS.danoPeligro[i] })) })),
    fallosHeridas: modo === "redencion" ? 0 : s.fallosHeridas,
    amedrentado: amedrentado ? { nombre: amedrentado.name, n: amedrentado.system.dificultad } : null,
    influjo: influjo.exitos ?? 0, impulsoAutos: impulso ? 2 : 0,
    herida: herida ? BS.heridas[herida.grado] : null,
    equipo: ayudantes(actor, car),
    conApoyo: ["desafio", "enfrentamiento"].includes(modo),
    apoyos: apoyosDisponibles(),
    prolongada: ["desafio", "enfrentamiento", "respuesta"].includes(modo) ? game.settings.get(ID, "prolongada") : null,
    puedeSuperar: modo === "tentacion" && s.superacion > 0,
    modos: Object.entries(opcionesDeModo()).map(([k, label]) => ({ k, label, sel: k === modoActual() }))
  };

  let v;
  if (rapido) {
    v = { rasgo, caracteristica: car, dificultad: datos.dificultad, tension: 0, extra: datos.fallosHeridas, autos: 0, equipo: 0, visibilidad: modoActual() };
  } else {
    const botones = [{ action: "tirar", label: modo === "ataque" ? tr("blacksad.UI.Atacar") : tr("blacksad.UI.TirarLosDados"), icon: "fa-solid fa-dice", default: true, callback: (ev, boton) => leerFormulario(boton.form) }];
    if (datos.puedeSuperar) botones.push({ action: "superar", label: tr("blacksad.UI.Superarla1Superacion"), icon: "fa-solid fa-hand", callback: () => ({ superar: true }) });
    v = await DialogV2.wait({
      window: { title: `${contra ? "Oponerse" : def.titulo}: ${actor.name}` },
      classes: CLASES, position: { width: 460 },
      content: await pintar("dialogo-tirada", datos), buttons: botones, rejectClose: false,
      render: (ev, dialogo) => {
        const raiz = dialogo?.element ?? dialogo;
        if (asunto && raiz.querySelector("[name='asunto']")) raiz.querySelector("[name='asunto']").value = asunto;
        // Al abrir «Más opciones» la ventana crece: se recoloca para que el botón de tirar no quede fuera.
        raiz.querySelector("details")?.addEventListener("toggle", () => dialogo?.setPosition?.({ height: "auto" }));
        activarDialogo(raiz, actor, datos);
      }
    });
  }
  if (!v || typeof v !== "object") return null;
  if (v.superar) {
    if (await actor.gastarSuperacion()) await nota(actor, tr("blacksad.UI.TentacionSuperada"), `<p>${tr("blacksad.UI.NameGasta1PuntoDeSuperacion2", { name: actor.name })}</p>`, { pag: 34 });
    return null;
  }

  return lanzar(actor, { modo, v, arma, objetivo, ficha, contra, amedrentado, herida, influjo, impulso, persecucion, danoArma: datos.danoArma });
}

function listaDificultades(modo) {
  const pistas = { tentacion: BS.tentaciones, instinto: BS.instinto, seduccion: BS.seduccion }[modo]
    ?? (modo === "peligro" ? BS.peligrosidad.map(p => p && tr("blacksad.UI.PeligrosidadP", { p: p.toLowerCase() })) : BS.dificultades);
  return pistas.map((label, i) => ({ i, label })).filter(d => d.label);
}

function apoyosDisponibles() {
  return game.messages.contents.slice(-40).filter(m => m.visible).map(m => ({ m, t: tiradaDe(m) }))
    .filter(({ t }) => t?.repeticionesDadas > 0 && !t.apoyoUsado)
    .map(({ m, t }) => ({ id: m.id, nombre: t.actor.nombre, n: t.repeticionesDadas }));
}

function leerFormulario(form) {
  const v = Object.fromEntries(new FormData(form).entries());
  v.intimidar = new FormData(form).getAll("intimidar");
  for (const k of ["dificultad", "tension", "extra", "autos", "equipo"]) v[k] = Math.max(0, Number(v[k]) || 0);
  return v;
}

/** Vista previa de la reserva de dados y de los fallos que habrá que superar. */
function activarDialogo(raiz, actor, datos) {
  const form = raiz.querySelector("form") ?? raiz;
  const ver = form.querySelector("[data-reserva]");
  const pintarReserva = () => {
    const v = leerFormulario(form);
    const c = form.elements?.caracteristica?.value ?? datos.caracteristica;
    const peligro = v.peligro?.split(".")[0];
    const car = peligro ? BS.peligros[peligro].caracteristica : c;
    const r = R.componerReserva(puntuacionDe(actor, car), v.tension);
    const grupos = Object.entries(r).map(([tipo, n]) => `<span class="bs-dado ${tipo}" aria-hidden="true"></span>`.repeat(n)).join("");
    const fallos = totalFallos(datos.modo, v, datos).reduce((a, x) => a + x.n, 0);
    const pocos = datos.modo === "ataque" && v.alcance && Object.keys(BS.alcances).indexOf(v.alcance) > Object.keys(BS.alcances).indexOf(datos.arma?.system.alcance ?? "inmediato");
    ver.innerHTML = `<span class="bs-reserva-dados" role="img" aria-label="${tr("blacksad.UI.AccionDeAccionTensionDeTension", { accion: r.accion, tension: r.tension, complementario: r.complementario })}">${grupos}</span>
      <span class="bs-reserva-fallos">${pocos ? tr("blacksad.UI.FueraDelAlcanceDeEstaArma") : fallos ? tr("blacksad.UI.FallosPEnContra", { fallos, p: fallos === 1 ? tr("blacksad.UI.Fallo") : tr("blacksad.UI.Fallos") }) : tr("blacksad.UI.SinFallosEnContra")}</span>`;
    raiz.querySelector("[data-action='tirar']")?.toggleAttribute("disabled", pocos);
  };
  form.addEventListener("input", pintarReserva);
  form.addEventListener("change", pintarReserva);
  pintarReserva();
}

/** Fallos añadidos a la tirada, desglosados. */
function totalFallos(modo, v, datos = {}) {
  const l = [];
  if (modo === "ataque") {
    const libre = v.indefenso === "on";
    l.push({ label: libre ? tr("blacksad.UI.DefensaNoSeDefiende") : tr("blacksad.UI.Defensa"), n: libre ? 0 : Number(v.defensa) || 0 });
    if (!libre && BS.alcances[v.alcance]?.defensa) l.push({ label: tr("blacksad.UI.AlcanceP", { p: BS.alcances[v.alcance].label.toLowerCase() }), n: BS.alcances[v.alcance].defensa });
  } else if (modo === "intimidacion") {
    l.push({ label: tr("blacksad.UI.Dificultad"), n: R.dificultadIntimidar(v.intimidar.map(k => BS.intimidar.find(m => m.clave === k).mod)) });
  } else if (v.dificultad) l.push({ label: tr("blacksad.UI.Dificultad"), n: v.dificultad });
  if (v.sinAtractivo === "on") l.push({ label: tr("blacksad.UI.NoLoEncuentraAtractivo"), n: 2 });
  if (v.extra) l.push({ label: datos.fallosHeridas === v.extra ? tr("blacksad.UI.Heridas") : tr("blacksad.UI.OtrosFallos"), n: v.extra });
  if (v.amedrentado === "on") l.push({ label: datos.amedrentado?.nombre ?? tr("blacksad.UI.Intimidado"), n: datos.amedrentado?.n ?? 0 });
  return l.filter(x => x.n);
}

/* ============================================ */
/*  Lanzamiento                                  */
/* ============================================ */

const ETIQUETA = { accion: "Acción", tension: "Tensión", complementario: "Complementario" };
const COLOR = {
  accion: { background: "#1c1c1d", foreground: "#ecebe7", outline: "#1c1c1d", edge: "#1c1c1d" },
  tension: { background: "#a3161a", foreground: "#ffffff", outline: "#a3161a", edge: "#a3161a" },
  complementario: { background: "#ecebe7", foreground: "#1c1c1d", outline: "#ecebe7", edge: "#ecebe7" }
};

/** Tira los dados de cada tipo y devuelve la tirada de Foundry y la lista de dados. */
async function tirarDados(reserva) {
  const partes = Object.entries(reserva).filter(([, n]) => n > 0);
  const roll = new Roll(partes.map(([tipo, n]) => `${n}d6[${ETIQUETA[tipo]}]`).join(" + "));
  // Colores para Dice So Nice.
  roll.dice.forEach((d, i) => { d.options.appearance = COLOR[partes[i][0]]; });
  await roll.evaluate();
  return { roll, dados: roll.dice.flatMap((d, i) => d.results.map(r => ({ tipo: partes[i][0], valor: r.result, mov: 0, repetido: false }))) };
}

async function lanzar(actor, { modo, v, arma, objetivo, ficha, contra, amedrentado, herida, influjo, impulso, persecucion, danoArma }) {
  const peligro = v.peligro ? v.peligro.split(".") : null;
  const caracteristica = peligro ? BS.peligros[peligro[0]].caracteristica : MODOS[modo].fija ?? v.caracteristica;
  const { roll, dados } = await tirarDados(R.componerReserva(puntuacionDe(actor, caracteristica), v.tension));
  const item = actor.items.get(v.rasgo);
  const equipo = v.equipo;
  const autos = [];
  if (influjo?.exitos) autos.push({ label: tr("blacksad.UI.SeduccionesPrevias2"), n: influjo.exitos });
  if (impulso) autos.push({ label: BS_IMPULSO[impulso], n: 2 });
  if (v.autos) autos.push({ label: tr("blacksad.UI.ExitosAutomaticos2"), n: v.autos });

  const t = {
    modo, titulo: v.asunto?.trim() || MODOS[modo].titulo, tipoTitulo: MODOS[modo].titulo,
    actor: { uuid: actor.uuid, nombre: actor.name, img: actor.img, principal: actor.esPrincipal },
    objetivo: objetivo ? { uuid: ficha?.document.uuid ?? objetivo.uuid, nombre: ficha?.name ?? objetivo.name } : null,
    caracteristica, nombreCaracteristica: nombreCaracteristica(caracteristica), puntuacion: puntuacionDe(actor, caracteristica),
    rasgo: item || equipo ? { nombre: item ? item.name : tr("blacksad.UI.TrabajandoEnEquipo"), valor: (item?.system.valor ?? 0) + equipo, equipo } : null,
    dados, fallos: totalFallos(modo, v, { fallosHeridas: actor.system.fallosHeridas, amedrentado: amedrentado ? { nombre: amedrentado.name, n: amedrentado.system.dificultad } : null }), autos,
    seisDoble: false, unoFalla: false,
    // En Instinto conviene fallar: los puntos de rasgo bajan los dados (22, 36).
    sentido: modo === "instinto" ? -1 : 1,
    repeticiones: 0, apoyo: v.apoyo === "on", prolongada: v.prolongada === "on",
    contra: contra?.id ?? null, persecucion,
    herida: herida?.id ?? null, recuperacion: modo === "recuperacion" ? BS.recuperacion[actor.system.salud].tiempo : null,
    arma: modo === "ataque" ? { nombre: arma?.name ?? tr("blacksad.UI.SinArmas"), dano: danoArma + (actor.system.impulso === "furia" && (!arma || arma.system.base === "fortaleza") ? 3 : 0), furia: actor.system.impulso === "furia" } : null,
    peligro: peligro ? { nombre: `${BS.peligros[peligro[0]].label}: ${BS.peligros[peligro[0]].grados[peligro[1]].toLowerCase()}`, dano: BS.danoPeligro[peligro[1]] } : null,
    registro: [], efectos: [], cerrada: false
  };
  if (v.apoyoDe) {
    const apoyo = tiradaDe(game.messages.get(v.apoyoDe));
    if (apoyo && !apoyo.apoyoUsado) {
      t.repeticiones = apoyo.repeticionesDadas;
      t.apoyoDe = v.apoyoDe;
      t.registro.push(`${apoyo.actor.nombre} lo apoya: puede repetir ${apoyo.repeticionesDadas} ${apoyo.repeticionesDadas === 1 ? "dado" : "dados"}`);
    }
  }
  if (v.amedrentado === "on") await amedrentado.delete();

  const datos = { speaker: ChatMessage.getSpeaker({ actor }), rolls: [roll], sound: CONFIG.sounds.dice, content: await pintarTirada(t), flags: { [ID]: { tirada: t } } };
  aplicarModo(datos, normalizarModo(v.visibilidad));
  return ChatMessage.create(datos);
}
const BS_IMPULSO = { amenazador: "Impulso: Amenazador", embelesar: "Impulso: Embelesar" };

/** Encrucijada resuelta sin tirada: solo ruedan los dados de tensión (31). */
export async function abrirEncrucijada(actor) {
  const n = await DialogV2.wait({
    window: { title: tr("blacksad.UI.EncrucijadaMoralName", { name: actor.name }) }, classes: CLASES, position: { width: 420 }, rejectClose: false,
    content: `<p>${tr("blacksad.UI.ParaCuandoNameHaceLoIncorrecto", { name: actor.name })}</p>`,
    buttons: [1, 2, 3].map(i => ({ action: `g${i}`, label: `${BS.encrucijadas[i]} (${i})`, default: i === 1, callback: () => i }))
  });
  if (![1, 2, 3].includes(n)) return;
  const { roll, dados } = await tirarDados({ tension: n });
  const cae = R.tensionPasaFactura(dados);
  if (cae) await actor.perderConciencia();
  const cuerpo = `<div class="bs-dados">${dados.map(d => `<span class="bs-dado tension v${d.valor}" role="img" aria-label="${d.valor}"></span>`).join("")}</div>
    <p>${!cae ? tr("blacksad.UI.SuConcienciaNoSeResiente") : actor.esPrincipal ? tr("blacksad.UI.Pierde1PuntoDeConcienciaY") : tr("blacksad.UI.HaCruzadoLaLinea")}</p>`;
  return nota(actor, tr("blacksad.UI.EncrucijadaMoralP", { p: BS.encrucijadas[n].toLowerCase() }), cuerpo, { pag: 31, rolls: [roll], sound: CONFIG.sounds.dice });
}

/* ============================================ */
/*  Tarjeta                                      */
/* ============================================ */

export async function pintarTirada(t) {
  const r = R.evaluar({ ...t, fallos: t.fallos.reduce((a, x) => a + x.n, 0), autos: t.autos.reduce((a, x) => a + x.n, 0) });
  const quedan = (t.rasgo?.valor ?? 0) - R.puntosMovidos(t.dados);
  const def = MODOS[t.modo];
  const esperando = t.cerrada && def.opuesto && !t.resolucion;
  const res = t.resolucion ?? (def.opuesto || t.modo === "respuesta" ? null : R.resultadoDesafio(r.balance));
  const signo = t.cerrada && res?.aspecto && !["ataque", "redencion", "instinto"].includes(t.modo) ? res : null;
  const b = r.balance;
  return pintar("tirada", {
    t, balance: b, abierta: !t.cerrada,
    marcador: b > 0 ? `${b} ${b === 1 ? tr("blacksad.UI.Exito2") : tr("blacksad.UI.Exitos")}` : b < 0 ? `${-b} ${b === -1 ? "fallo" : "fallos"}` : tr("blacksad.UI.NiExitosNiFallos"),
    dados: r.dados.map((d, i) => ({
      ...d, i, etiqueta: ETIQUETA[d.tipo], movido: !!d.mov, desde: d.valor,
      estado: d.fallo ? "falla" : d.exitos ? (d.cancelado ? "anulado" : "exito") : "nada",
      leyenda: `${ETIQUETA[d.tipo]}, ${d.cara}${d.fallo ? ", fallo" : d.exitos ? `, ${d.exitos === 2 ? tr("blacksad.UI.ExitoDoble") : tr("blacksad.UI.Exito2")}${d.cancelado ? " anulado" : ""}` : ""}${d.repetido ? ", repetido" : ""}`,
      repetible: !t.cerrada && R.puedeRepetir(d),
      sube: !t.cerrada && quedan > 0 && R.puedeMover(t.dados[i], t.sentido),
      flecha: t.sentido > 0 ? "up" : "down"
    })),
    quedan, movidos: R.puntosMovidos(t.dados) > 0,
    otroSentido: t.modo === "instinto" && t.rasgo ? (t.sentido > 0 ? "abajo" : "arriba") : null,
    paraDano: t.modo === "peligro" ? "dueno" : "objetivo",
    resultado: t.cerrada && !esperando ? res?.texto : null, esperando,
    clave: res?.clave ?? "",
    aspecto: signo ? { signo: signo.aspecto, duracion: signo.duracion, texto: BS.signos[signo.aspecto].toLowerCase(), uuid: t.actor.uuid } : null,
    rasguno: t.cerrada && t.modo === "ataque" && b === 0 ? Math.floor(t.arma.dano / 2) : 0
  });
}

async function guardar(mensaje, t) {
  return mensaje.update({ content: await pintarTirada(t), [`flags.${ID}.tirada`]: t });
}

/** Repite los dados elegidos y anima los nuevos con Dice So Nice si está activo. */
async function repetir(t, indices) {
  const elegidos = indices.filter(i => t.dados[i] && R.puedeRepetir(t.dados[i]));
  if (!elegidos.length) return 0;
  const reserva = { accion: 0, complementario: 0 };
  for (const i of elegidos) reserva[t.dados[i].tipo]++;
  const { roll, dados } = await tirarDados(reserva);
  const v = visibilidadDados();
  await game.dice3d?.showForRoll(roll, game.user, true, v.whisper, v.blind);
  for (const i of elegidos) {
    const k = dados.findIndex(d => d.tipo === t.dados[i].tipo);
    t.dados[i] = { ...dados.splice(k, 1)[0], repetido: true };
  }
  return elegidos.length;
}

const sinMover = t => t.dados.forEach(d => { d.mov = 0; });

/* ============================================ */
/*  Botones del chat                             */
/* ============================================ */

export function prepararMensaje(mensaje, html) {
  const f = mensaje.flags?.[ID];
  if (!f) return;
  html.classList.add("blacksad-chat");
  const t = f.tirada;
  const dueno = game.user.isGM || (t ? mensaje.isAuthor && !!actorDe(t.actor.uuid)?.isOwner : false);
  const objetivo = actorDe(t?.objetivo?.uuid ?? f.dano?.uuid ?? f.pregunta?.uuid);
  const permisos = { todos: true, dueno, gm: game.user.isGM, objetivo: game.user.isGM || !!objetivo?.isOwner, rival: !dueno && !!miPersonaje(), oponente: game.user.isGM || (objetivo ? objetivo.isOwner : !mensaje.isAuthor && !!miPersonaje()) };
  // El director activa en contra desde la misma tarjeta que controla.
  if (game.user.isGM && t && !t.cerrada) permisos.rival = true;
  for (const el of html.querySelectorAll("[data-para]")) if (!permisos[el.dataset.para]) el.remove();
  if (t && !t.cerrada && !dueno && !permisos.rival) html.querySelectorAll("button.bs-dado").forEach(b => { b.disabled = true; });
  html.querySelectorAll(".bs-botones").forEach(d => { if (!d.children.length) d.remove(); });
  // El daño que ya se aplicó se ve en el propio botón: así no se aplica dos veces sin querer.
  if (t && danoAplicado(mensaje)) html.querySelectorAll("[data-bs='danar']").forEach(b => { b.classList.add("bs-hecho"); b.classList.remove("bs-principal", "bs-peligro-boton"); b.textContent = `✓ ${tr("blacksad.UI.DanoAplicado")}`; });

  html.addEventListener("click", async ev => {
    const boton = ev.target.closest("[data-bs]");
    if (!boton || !html.contains(boton)) return;
    ev.preventDefault();
    if (boton.dataset.bs === "elegir") {
      boton.setAttribute("aria-pressed", String(boton.getAttribute("aria-pressed") !== "true"));
      return;
    }
    boton.disabled = true;
    const elegidos = Array.from(html.querySelectorAll("[data-bs='elegir'][aria-pressed='true']")).map(b => Number(b.dataset.i));
    try { await ACCIONES[boton.dataset.bs]?.(mensaje, boton.dataset, elegidos); }
    catch (err) { console.error("Blacksad |", err); ui.notifications.error(tr("blacksad.UI.AlgoHaFalladoPuedesInformarDel")); }
    finally { boton.disabled = false; }
  });
}

/** Personaje con el que actúa el usuario: su token seleccionado o su personaje asignado. */
/** ¿Ya hay una tarjeta de daño, sin deshacer, que salió de esta tirada (para ese personaje)? */
export const danoAplicado = (mensaje, uuid = null) => game.messages.some(m => { const d = m.getFlag(ID, "dano"); return d && d.tirada === mensaje.id && !d.deshecho && (!uuid || d.uuid === uuid); });

export const miPersonaje = () => canvas.tokens?.controlled.find(t => t.actor?.isOwner && t.actor.type !== "escenario")?.actor ?? game.user.character ?? null;

const ACCIONES = {
  async activar(mensaje, ds, elegidos) {
    const t = copia(tiradaDe(mensaje));
    const actor = actorDe(t.actor.uuid);
    const a = await elegirAspecto(actor, { titulo: tr("blacksad.UI.ActivarUnAspecto"), objetivo: actorDe(t.objetivo?.uuid), elegidos: elegidos.length, conSentido: t.modo === "instinto" });
    if (!a || !(await actor.gastarSuperacion())) return;
    sinMover(t);
    const n = await repetir(t, elegidos);
    if (a.sentido === "negativo") t.unoFalla = true;
    else t.seisDoble = true;
    t.registro.push(tr("blacksad.UI.ActivaNombrePP2", { nombre: a.nombre, p: n ? tr("blacksad.UI.YRepiteNP", { n, p: n === 1 ? tr("blacksad.UI.Dado") : tr("blacksad.UI.Dados") }) : "", p2: actor.esPrincipal ? tr("blacksad.UI.N1Superacion") : "" }));
    await guardar(mensaje, t);
    await actor.consumirAspecto(a.id);
    // Si perjudica a un personaje principal, este gana Superación (35, 39). Lo aplica el director.
    const rival = actorDe(t.objetivo?.uuid);
    if (rival?.esPrincipal && rival !== actor) await nota(actor, tr("blacksad.UI.AspectoActivado"), `<p>${tr("blacksad.UI.NombrePerjudicaA", { nombre: a.nombre })} <strong>${rival.name}</strong>${tr("blacksad.UI.QueGana1PuntoDeSuperacion")}</p>`, { pag: 39, flags: { compensa: { uuid: rival.uuid, mensaje: mensaje.id } } });
  },

  /** Activar un aspecto contra la tirada de otro. Se pide con un mensaje: su autor lo verifica el servidor. */
  async contra(mensaje, ds, elegidos) {
    if (!hayDirector()) return;
    const t = tiradaDe(mensaje);
    const victima = actorDe(t.actor.uuid);
    const mio = game.user.isGM ? null : miPersonaje();
    if (!elegidos.length) return ui.notifications.warn(tr("blacksad.UI.EligePrimeroLosDadosQueDebe"));
    const a = await elegirAspecto(victima, { titulo: tr("blacksad.UI.ActivarEnContraDeName", { name: victima.name }), extra: mio, elegidos: elegidos.length });
    if (!a) return;
    if (mio && mio.system.superacion < 1) return ui.notifications.warn(tr("blacksad.UI.NameNoTienePuntosDeSuperacion", { name: mio.name }));
    const peticion = { mensaje: mensaje.id, por: mio?.uuid ?? null, aspecto: a.nombre, aspectoId: a.id ?? null, duenoAspecto: a.uuid ?? null, dados: elegidos };
    // Su propia complicación puede rechazarse pagando (39-40).
    if (a.tipo === tr("blacksad.UI.Complicacion") && victima.esPrincipal && !a.esExtra) {
      return nota(mio ?? victima, tr("blacksad.UI.LaComplicacionAsoma"), `<p>${tr("blacksad.UI.NombreSeActivaContra", { nombre: a.nombre })} <strong>${victima.name}</strong>${tr("blacksad.UI.PuedeEncajarlaYGanar1Punto")}</p>`, {
        pag: 39, flags: { pregunta: { uuid: victima.uuid, peticion } },
        botones: [{ bs: "encajar", texto: tr("blacksad.UI.Encajarla1"), para: "objetivo" }, { bs: "sobreponerse", texto: tr("blacksad.UI.Sobreponerse1"), para: "objetivo" }]
      });
    }
    return nota(mio, tr("blacksad.UI.EnContra"), `<p>${tr("blacksad.UI.PNombreContra", { p: mio ? `<strong>${mio.name}</strong> activa` : tr("blacksad.UI.SeActiva"), nombre: a.nombre })} <strong>${victima.name}</strong>.</p>`, { flags: { peticion } });
  },

  async encajar(mensaje) {
    if (!hayDirector()) return;
    const { peticion } = mensaje.getFlag(ID, "pregunta");
    if (yaRespondida(mensaje)) return;
    return nota(actorDe(mensaje.getFlag(ID, "pregunta").uuid), tr("blacksad.UI.EncajaElGolpe"), `<p>${tr("blacksad.UI.AspectoPuedeConElEstaVez", { aspecto: peticion.aspecto })}</p>`, { flags: { peticion: { ...peticion, pregunta: mensaje.id } } });
  },

  async sobreponerse(mensaje) {
    const { uuid, peticion } = mensaje.getFlag(ID, "pregunta");
    const actor = actorDe(uuid);
    if (yaRespondida(mensaje) || !(await actor.gastarSuperacion())) return;
    return nota(actor, tr("blacksad.UI.SeSobrepone"), `<p>${tr("blacksad.UI.NameGasta1PuntoDeSuperacion3", { name: actor.name, aspecto: peticion.aspecto })}</p>`, { flags: { respondida: mensaje.id } });
  },

  async apoyo(mensaje, ds, elegidos) {
    const t = copia(tiradaDe(mensaje));
    if (!elegidos.length) return ui.notifications.warn(tr("blacksad.UI.EligePrimeroLosDadosQueQuieres"));
    if (elegidos.length > t.repeticiones) return ui.notifications.warn(tr("blacksad.UI.ElApoyoPermiteRepetirRepeticionesDados", { repeticiones: t.repeticiones }));
    sinMover(t);
    const n = await repetir(t, elegidos);
    t.repeticiones -= n;
    t.registro.push(tr("blacksad.UI.RepiteNPGraciasAlApoyo", { n, p: n === 1 ? tr("blacksad.UI.Dado") : tr("blacksad.UI.Dados") }));
    return guardar(mensaje, t);
  },

  async mover(mensaje, ds) {
    const t = copia(tiradaDe(mensaje));
    const d = t.dados[Number(ds.i)];
    if (R.puntosMovidos(t.dados) >= t.rasgo.valor || !R.puedeMover(d, t.sentido)) return;
    d.mov += t.sentido;
    return guardar(mensaje, t);
  },

  async deshacer(mensaje) {
    const t = copia(tiradaDe(mensaje));
    sinMover(t);
    return guardar(mensaje, t);
  },

  async sentido(mensaje) {
    const t = copia(tiradaDe(mensaje));
    sinMover(t);
    t.sentido *= -1;
    return guardar(mensaje, t);
  },

  async mejor(mensaje) {
    const t = copia(tiradaDe(mensaje));
    const plano = { ...t, fallos: t.fallos.reduce((a, x) => a + x.n, 0), autos: t.autos.reduce((a, x) => a + x.n, 0) };
    t.dados = R.mejorReparto(plano, t.rasgo.valor, t.sentido);
    if (!R.puntosMovidos(t.dados)) ui.notifications.info(tr("blacksad.UI.MoverPuntosNoCambiariaElResultado"));
    return guardar(mensaje, t);
  },

  cerrar: mensaje => cerrar(mensaje),

  async oponerse(mensaje) {
    const t = tiradaDe(mensaje);
    if (!hayDirector()) return;
    if (respuestaA(mensaje)) return ui.notifications.warn(tr("blacksad.UI.YaHayUnaRespuestaAEsta"));
    const actor = actorDe(t.objetivo?.uuid) ?? miPersonaje();
    if (!actor) return ui.notifications.warn(tr("blacksad.UI.SeleccionaElTokenQueSeOpone"));
    const fija = ["seduccion", "intimidacion"].includes(t.modo) ? "voluntad" : t.persecucion ? "reflejos" : undefined;
    return abrirTirada(actor, { modo: "respuesta", caracteristica: fija, contra: mensaje });
  },

  /** Resistir la seducción pagando, sin tirar (50). */
  async resistir(mensaje) {
    const actor = actorDe(tiradaDe(mensaje).objetivo?.uuid);
    if (respuestaA(mensaje) || !actor || !(await actor.gastarSuperacion())) return;
    return nota(actor, tr("blacksad.UI.ResisteLaSeduccion"), `<p>${tr("blacksad.UI.NameGasta1PuntoDeSuperacion4", { name: actor.name })}</p>`, { pag: 50, flags: { respondida: mensaje.id } });
  },

  async aspecto(mensaje, ds) {
    const actor = actorDe(ds.uuid);
    if (!actor?.isOwner) return ui.notifications.warn(tr("blacksad.UI.SoloPuedeAnotarloQuienControlaA"));
    return anotarAspecto(actor, { signo: ds.signo, duracion: ds.duracion });
  },

  async danar(mensaje, ds) {
    const t = tiradaDe(mensaje);
    const uno = t.modo === "peligro" ? actorDe(t.actor.uuid) : actorDe(t.objetivo?.uuid);
    const victimas = uno ? [uno] : (canvas.tokens?.controlled ?? []).map(x => x.actor).filter(a => a?.isOwner);
    if (!victimas.length) return ui.notifications.warn(tr("blacksad.UI.SeleccionaElTokenQueRecibeEl"));
    for (const a of victimas) {
      if (danoAplicado(mensaje, a.uuid) && !(await DialogV2.confirm({ window: { title: tr("blacksad.UI.YaAplicadoTitulo") }, classes: CLASES, rejectClose: false, content: `<p>${tr("blacksad.UI.YaAplicado", { name: foundry.utils.escapeHTML(a.name) })}</p>` }))) continue;
      await dialogoDano(a, Number(ds.dano), { origen: t.arma?.nombre ?? t.peligro?.nombre ?? "", atacante: t.actor.uuid, tirada: mensaje.id });
    }
  },

  /** Vuelta atrás de un daño aplicado por error. */
  async deshacer(mensaje) {
    const d = copia(mensaje.getFlag(ID, "dano"));
    const actor = actorDe(d.uuid);
    if (!actor?.isOwner || d.deshecho) return;
    await actor.deshacerDano(d);
    if (mensaje.isOwner || game.user.isGM) return repintarDano(mensaje, actor, { ...d, deshecho: true });
    return nota(actor, tr("blacksad.UI.DeshaceElDano"), `<p>${tr("blacksad.UI.NameVuelveAComoEstaba", { name: foundry.utils.escapeHTML(actor.name) })}</p>`, { flags: { deshecha: { mensaje: mensaje.id } } });
  },

  /** Tirada que pide el director desde la mesa del caso: cada jugador la hace con su personaje. */
  async pedida(mensaje, ds) {
    const p = mensaje.getFlag(ID, "pedida");
    const actor = miPersonaje();
    if (!actor) return ui.notifications.warn(tr("blacksad.UI.NecesitasUnPersonaje"));
    return abrirTirada(actor, { caracteristica: p.caracteristica, dificultad: p.dificultad, asunto: p.asunto });
  },

  /** «No es tan grave como parece» (34, 46). */
  async aliviar(mensaje) {
    const d = copia(mensaje.getFlag(ID, "dano"));
    const actor = actorDe(d.uuid);
    if (!d.herida || !actor) return;
    const grado = await actor.reducirHerida(d.herida, d.restante);
    if (grado === null) return;
    // El director fuerza el efecto entregando el punto al jugador afectado (35).
    const atacante = actorDe(d.atacante);
    if (!actor.esPrincipal && atacante?.esPrincipal && atacante.isOwner) await atacante.ganarSuperacion();
    d.grado = grado;
    if (!grado) d.herida = null;
    d.aliviada = (d.aliviada ?? 0) + 1;
    return mensaje.isOwner || game.user.isGM ? repintarDano(mensaje, actor, d) : nota(actor, tr("blacksad.UI.NoEsTanGraveComoParece"), `<p>${tr("blacksad.UI.NameGasta1PuntoDeSuperacion5", { name: actor.name, p: BS.heridas[grado].toLowerCase() })}</p>`, { flags: { aliviada: { mensaje: mensaje.id, grado } } });
  }
};

const respuestaA = mensaje => game.messages.some(m => m.getFlag(ID, "respondida") === mensaje.id || tiradaDe(m)?.contra === mensaje.id);
const yaRespondida = mensaje => {
  const ya = game.messages.some(m => m.getFlag(ID, "respondida") === mensaje.id || m.getFlag(ID, "peticion")?.pregunta === mensaje.id);
  if (ya) ui.notifications.info(tr("blacksad.UI.EstaComplicacionYaEstaResuelta"));
  return ya;
};

/* ============================================ */
/*  Cierre y consecuencias                       */
/* ============================================ */

async function cerrar(mensaje) {
  const t = copia(tiradaDe(mensaje));
  if (t.cerrada) return;
  const actor = actorDe(t.actor.uuid);
  if (!actor) return;
  const s = actor.system;
  const plano = { ...t, fallos: t.fallos.reduce((a, x) => a + x.n, 0), autos: t.autos.reduce((a, x) => a + x.n, 0) };
  const { balance } = R.evaluar(plano);
  t.cerrada = true;
  t.balance = balance;
  const exito = balance >= 1;
  let pierde = R.tensionPasaFactura(t.dados) && tr("blacksad.UI.LosDadosDeTension");
  const falloBlanco = R.complementarioFalla(t.dados);

  switch (t.modo) {
    case "ataque":
      t.dano = R.danoAtaque(plano, t.arma.dano, { complementariosA1: game.settings.get(ID, "complementariosA1") && !t.arma.furia });
      if (t.arma.furia) await actor.update({ "system.impulso": "" });
      break;
    case "peligro":
      t.dano = exito ? 0 : balance === 0 ? Math.floor(t.peligro.dano / 2) : t.peligro.dano * -balance;
      if (exito) t.efectos.push(tr("blacksad.UI.EscapaSinMasSecuelasQueEl"));
      break;
    case "tentacion":
      if (exito) { await actor.ganarSuperacion(); t.efectos.push(tr("blacksad.UI.ResisteLaTentacionYGana1")); }
      else { t.efectos.push(tr("blacksad.UI.CaeEnLaTentacion")); if (falloBlanco) pierde ||= tr("blacksad.UI.UnFalloEnLosDadosComplementarios"); }
      break;
    case "redencion": {
      const n = 1 + Math.max(0, balance);
      const conciencia = Math.min(10, s.conciencia + n);
      await actor.update({ "system.conciencia": conciencia, "system.superacion": s.superacion + (conciencia - s.conciencia), "system.redencionUsada": true });
      t.efectos.push(tr("blacksad.UI.RecuperaConcienciaDeConcienciaYOtro", { conciencia: conciencia - s.conciencia }));
      break;
    }
    case "instinto":
      if (exito) { await actor.update({ "system.instintoBloqueado": true }); t.efectos.push(tr("blacksad.UI.SeImponeLaRazonNoPodra")); }
      else if (balance < 0) {
        await actor.update({ "system.instinto": s.instinto + 1 });
        t.efectos.push(tr("blacksad.UI.SeDejaLlevarGana1Punto"));
        if (falloBlanco) pierde ||= tr("blacksad.UI.UnFalloEnLosDadosComplementarios");
      } else t.efectos.push(tr("blacksad.UI.NiLaRazonNiElInstinto"));
      break;
    case "recuperacion":
      if (exito) { await actor.mejorarSalud(); t.efectos.push(tr("blacksad.UI.PasaAEstarP", { p: BS.salud[actor.system.salud].toLowerCase() })); }
      else t.efectos.push(tr("blacksad.UI.SigueP", { p: BS.salud[s.salud].toLowerCase() }));
      break;
    case "auxilios":
      t.efectos.push(exito ? tr("blacksad.UI.LaHeridaDeNombreBajaUn", { nombre: t.objetivo.nombre }) : tr("blacksad.UI.NoConsigueAliviarLaHeridaDe", { nombre: t.objetivo.nombre }));
      break;
    case "intimidacion": case "seduccion":
      if (["amenazador", "embelesar"].includes(s.impulso)) await actor.update({ "system.impulso": "" });
  }

  if (t.modo === "respuesta") {
    const a = tiradaDe(game.messages.get(t.contra));
    const dif = a.balance - balance;
    const base = R.resultadoEnfrentamiento(dif);
    const [gana, pierdeEl] = dif >= 0 ? [a, t] : [t, a];
    t.resolucion = { ...base, dif, ganaIniciador: dif > 0, iniciador: a.actor, gana: dif ? gana.actor : null, pierde: dif ? pierdeEl.actor : null };
    if (a.modo === "seduccion" && dif > 0 && falloBlanco) pierde ||= tr("blacksad.UI.UnFalloEnLosDadosComplementarios");
  }
  if (t.apoyo && exito && !MODOS[t.modo].opuesto) {
    t.repeticionesDadas = balance;
    t.efectos.push(tr("blacksad.UI.ElPersonajeApoyadoPodraRepetirBalance", { balance, p: balance === 1 ? tr("blacksad.UI.Dado") : tr("blacksad.UI.Dados") }));
  }
  if (pierde && actor.esPrincipal && s.conciencia > 0) {
    t.efectos.push(tr("blacksad.UI.Pierde1PuntoDeConcienciaPor", { pierde }));
    await actor.perderConciencia();
  }
  return guardar(mensaje, t);
}

/** Efectos sobre otros actores. Los aplica un único director al ver el mensaje. */
export async function alCrearMensaje(mensaje) {
  if (!esGMActivo()) return;
  const f = mensaje.flags?.[ID] ?? {};
  if (f.tirada?.apoyoDe) {
    const m = game.messages.get(f.tirada.apoyoDe);
    const t = copia(tiradaDe(m) ?? null);
    if (t) { t.apoyoUsado = true; await guardar(m, t); }
  }
  if (f.compensa) {
    const t = tiradaDe(game.messages.get(f.compensa.mensaje));
    // Solo si el autor controla la tirada que perjudica a ese personaje.
    if (t && actorDe(t.actor.uuid)?.testUserPermission(mensaje.author, "OWNER") && actorDe(t.objetivo?.uuid)?.uuid === f.compensa.uuid) await actorDe(f.compensa.uuid)?.ganarSuperacion();
  }
  if (f.aliviada) {
    const m = game.messages.get(f.aliviada.mensaje);
    const d = copia(m?.getFlag(ID, "dano") ?? null);
    const actor = actorDe(d?.uuid);
    if (d && actor?.testUserPermission(mensaje.author, "OWNER")) {
      const real = actor.system.heridas.find(h => h.id === d.herida)?.grado ?? 0;
      await repintarDano(m, actor, { ...d, grado: real, herida: real ? d.herida : null, aliviada: (d.aliviada ?? 0) + 1 });
    }
  }
  if (f.deshecha) {
    const m = game.messages.get(f.deshecha.mensaje);
    const d = copia(m?.getFlag(ID, "dano") ?? null);
    const actor = actorDe(d?.uuid);
    if (d && !d.deshecho && actor?.testUserPermission(mensaje.author, "OWNER")) await repintarDano(m, actor, { ...d, deshecho: true });
  }
  if (f.peticion) await aplicarEnContra(mensaje, f.peticion);
}

async function aplicarEnContra(peticionMsg, p) {
  const mensaje = game.messages.get(p.mensaje);
  const t = copia(tiradaDe(mensaje) ?? null);
  const autor = peticionMsg.author;
  if (!t || t.cerrada) return ui.notifications.warn(tr("blacksad.UI.LaTiradaYaEstabaCerradaEl"));
  const victima = actorDe(t.actor.uuid);
  const quien = actorDe(p.por);
  if (p.pregunta) {
    // Respuesta a una complicación: la envía quien controla a la víctima y debe coincidir con la pregunta.
    const pregunta = game.messages.get(p.pregunta)?.getFlag(ID, "pregunta");
    if (pregunta?.peticion.mensaje !== p.mensaje || !victima.testUserPermission(autor, "OWNER")) return;
    p = { ...pregunta.peticion };
  } else if (!autor.isGM && !quien?.testUserPermission(autor, "OWNER")) return;
  const pagador = actorDe(p.por);
  if (pagador && !(await pagador.gastarSuperacion())) return;
  sinMover(t);
  const n = await repetir(t, p.dados);
  t.unoFalla = true;
  t.registro.push(tr("blacksad.UI.EnContraAspectoObligaARepetir", { aspecto: p.aspecto, n, p: n === 1 ? tr("blacksad.UI.Dado") : tr("blacksad.UI.Dados"), p2: victima.esPrincipal ? tr("blacksad.UI.N1Superacion2") : "" }));
  await guardar(mensaje, t);
  if (victima.esPrincipal) await victima.ganarSuperacion();
  if (p.aspectoId) await actorDe(p.duenoAspecto)?.consumirAspecto(p.aspectoId);
}

export async function alActualizarMensaje(mensaje, cambios) {
  if (!esGMActivo() || !foundry.utils.getProperty(cambios, `flags.${ID}.tirada.cerrada`)) return;
  const t = tiradaDe(mensaje);
  // Un enfrentamiento se aplica cuando se cierra la respuesta.
  if (t.aplicada || MODOS[t.modo].opuesto) return;
  const nueva = copia(t);
  nueva.aplicada = true;
  if (t.modo === "auxilios") await actorDe(t.objetivo.uuid)?.atenderHerida(t.herida, t.balance >= 1);
  if (t.resolucion) await resolverEnfrentamiento(t, nueva);
  if (t.prolongada) await sumarProlongada(Math.max(0, t.resolucion ? -t.resolucion.dif : t.balance));
  return guardar(mensaje, nueva);
}

async function sumarProlongada(n) {
  const p = game.settings.get(ID, "prolongada");
  if (!p.activa) return;
  await game.settings.set(ID, "prolongada", { ...p, exitos: Math.min(p.meta, p.exitos + n), intentos: p.intentos + 1 });
}

async function resolverEnfrentamiento(t, nueva) {
  const mensajeA = game.messages.get(t.contra);
  const a = copia(tiradaDe(mensajeA) ?? null);
  if (!a || a.aplicada) return;
  const r = t.resolucion;
  const iniciador = actorDe(a.actor.uuid);
  const oponente = actorDe(t.actor.uuid);
  const n = Math.abs(r.dif);
  a.aplicada = true;
  a.resolucion = r;
  if (a.apoyo && r.ganaIniciador) {
    a.repeticionesDadas = n;
    a.efectos.push(tr("blacksad.UI.ElPersonajeApoyadoPodraRepetirN", { n, p: n === 1 ? tr("blacksad.UI.Dado") : tr("blacksad.UI.Dados") }));
  }
  if (a.prolongada) await sumarProlongada(r.ganaIniciador ? n : 0);
  if (a.modo === "intimidacion" && r.ganaIniciador) {
    // +1 a la dificultad de su siguiente acción contra el intimidador por cada éxito (53).
    await oponente.createEmbeddedDocuments("Item", [{ name: tr("blacksad.UI.Intimidado"), type: "aspecto", img: `systems/${ID}/assets/iconos/aspecto-negativo.svg`, system: { signo: "negativo", duracion: "escena", contra: iniciador.uuid, dificultad: n } }]);
    nueva.efectos.push(tr("blacksad.UI.QuedaIntimidadoNALaDificultad", { n, name: iniciador.name }));
  }
  if (a.modo === "seduccion") {
    const ruta = `system.seduccion.${oponente.id}`;
    const previo = iniciador.system.seduccion?.[oponente.id] ?? {};
    if (r.ganaIniciador) {
      await iniciador.update({ [ruta]: { nombre: oponente.name, exitos: (previo.exitos ?? 0) + 1, resistidas: 0 } });
      nueva.efectos.push(tr("blacksad.UI.NameSuma1ExitoAutomaticoPara", { name: iniciador.name }));
    } else if (r.dif < 0) {
      const resistidas = (previo.resistidas ?? 0) + 1;
      const libre = resistidas >= 3 && previo.exitos;
      await iniciador.update({ [ruta]: { nombre: oponente.name, exitos: libre ? 0 : previo.exitos ?? 0, resistidas: libre ? 0 : resistidas } });
      if (libre) {
        await oponente.createEmbeddedDocuments("Item", [{ name: tr("blacksad.UI.LibreDelInflujo"), type: "aspecto", img: `systems/${ID}/assets/iconos/aspecto-positivo.svg`, system: { signo: "positivo", duracion: "permanente" } }]);
        nueva.efectos.push(tr("blacksad.UI.TresVictoriasSeguidasRompeElInflujo"));
      }
    }
  }
  if (a.persecucion && r.dif) {
    const p = game.settings.get(ID, "persecucion");
    if (p.activa) {
      const paso = R.avanzarPersecucion(p.distancia, r.ganaIniciador, a.persecucion.fase === "detener");
      await game.settings.set(ID, "persecucion", { ...p, ...paso });
      nueva.efectos.push(paso.fin === "atrapado" ? tr("blacksad.UI.LaPersecucionTerminaLoHaDetenido") : paso.fin === "huido" ? tr("blacksad.UI.DaEsquinazoASuPerseguidor") : tr("blacksad.UI.DistanciaP", { p: BS.distancias[paso.distancia].toLowerCase() }));
    }
  }
  await guardar(mensajeA, a);
}

/* ============================================ */
/*  Aspectos y daño                              */
/* ============================================ */

/** Diálogo para elegir qué aspecto se activa. */
async function elegirAspecto(actor, { titulo, objetivo = null, extra = null, elegidos = 0, conSentido = false }) {
  const grupos = [];
  const visible = a => a && (a.isOwner || a.testUserPermission(game.user, "OBSERVER"));
  const meter = (nombre, a, esExtra) => { if (visible(a) && a.aspectos.length) grupos.push({ nombre, aspectos: a.aspectos.map(x => ({ ...x, uuid: a.uuid, esExtra })) }); };
  meter(actor.name, actor);
  meter(extra?.name, extra, true);
  meter(objetivo?.name, objetivo, true);
  const escena = leerEscena();
  if (escena.descriptores.length || escena.concepto) grupos.push({ nombre: escena.nombre || tr("blacksad.UI.LaEscena"), aspectos: [escena.concepto, ...escena.descriptores].filter(Boolean).map(nombre => ({ nombre, tipo: tr("blacksad.UI.Situacion") })) });
  const plano = grupos.flatMap(g => g.aspectos);
  plano.forEach((a, i) => { a.i = i; });
  return DialogV2.wait({
    window: { title: titulo }, classes: CLASES, position: { width: 460 }, rejectClose: false,
    content: await pintar("dialogo-aspecto", { grupos, elegidos, conSentido }),
    buttons: [{
      action: "activar", label: tr("blacksad.UI.Activar"), icon: "fa-solid fa-bolt", default: true,
      callback: (ev, boton) => {
        const v = Object.fromEntries(new FormData(boton.form).entries());
        const a = v.libre?.trim() ? { nombre: v.libre.trim(), tipo: tr("blacksad.UI.Implicito") } : plano[Number(v.aspecto)];
        return a && v.aspecto !== "" || a?.tipo === tr("blacksad.UI.Implicito") ? { ...a, sentido: v.sentido ?? "positivo" } : null;
      }
    }]
  }).then(r => (r && typeof r === "object" ? r : null));
}

/** Tercer uso de un aspecto: añadir un elemento narrativo a la escena (39). */
export async function elementoNarrativo(actor, nombre, id) {
  const texto = await pedirTexto({ titulo: tr("blacksad.UI.ActivarNombre", { nombre }), etiqueta: tr("blacksad.UI.QueElementoIntroducesEnLaHistoria"), boton: actor.esPrincipal ? tr("blacksad.UI.Gastar1Superacion") : tr("blacksad.UI.Anadir"), area: true });
  if (!texto || !(await actor.gastarSuperacion())) return;
  await nota(actor, tr("blacksad.UI.ActivaNombre", { nombre }), `<p>${foundry.utils.escapeHTML(texto)}</p>`, { pag: 39 });
  return actor.consumirAspecto(id);
}

export async function pedirTexto({ titulo, etiqueta, boton = "Aceptar", valor = "", area = false }) {
  const campo = area ? `<textarea name="texto" rows="3" autofocus required></textarea>` : `<input type="text" name="texto" value="${foundry.utils.escapeHTML(valor)}" autofocus required>`;
  const r = await DialogV2.wait({
    window: { title: titulo }, classes: CLASES, position: { width: 420 }, rejectClose: false,
    content: `<label class="bs-campo"><span>${etiqueta}</span>${campo}</label>`,
    buttons: [{ action: "ok", label: boton, default: true, callback: (ev, b) => ({ texto: b.form.elements.texto.value.trim() }) }]
  });
  return r?.texto || null;
}

export async function anotarAspecto(actor, { signo = "positivo", duracion = "escena" } = {}) {
  const nombre = await pedirTexto({ titulo: tr("blacksad.UI.AspectoTemporalP", { p: BS.signos[signo].toLowerCase() }), etiqueta: tr("blacksad.UI.QueLeHaPasadoAName", { name: actor.name }), boton: tr("blacksad.UI.Anotar") });
  if (nombre) return actor.createEmbeddedDocuments("Item", [{ name: nombre, type: "aspecto", img: `systems/${ID}/assets/iconos/aspecto-${signo}.svg`, system: { signo, duracion } }]);
}

/** Confirma Protección, cobertura y Dureza antes de aplicar el daño. */
export async function dialogoDano(actor, bruto, { origen = "", atacante = null, tirada = null } = {}) {
  const v = await DialogV2.wait({
    window: { title: tr("blacksad.UI.DanoAName", { name: actor.name }) }, classes: CLASES, position: { width: 420 }, rejectClose: false,
    content: await pintar("dialogo-dano", { actor, bruto, origen, proteccion: actor.system.proteccion, aguante: actor.system.aguante, dureza: actor.system.impulso === "dureza" }),
    buttons: [{ action: "ok", label: tr("blacksad.UI.AplicarDano"), icon: "fa-solid fa-burst", default: true, callback: (ev, b) => ({ bruto: Number(b.form.elements.bruto.value) || 0, proteccion: Number(b.form.elements.proteccion.value) || 0, dureza: !!b.form.elements.dureza?.checked }) }]
  });
  if (!v || typeof v !== "object") return;
  return actor.recibirDano(v.bruto, { proteccion: v.proteccion, reduccion: v.dureza ? 10 : 0, origen, atacante, tirada });
}

registraDatos({ ETIQUETA, BS_IMPULSO });
