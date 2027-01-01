import { registraDatos } from "./i18n.mjs";
export const ID = "blacksad";
export const RUTA = `systems/${ID}`;
export const icono = n => `${RUTA}/assets/iconos/${n}.svg`;

/** Tablas del manual. Entre paréntesis, la página. */
export const BS = {
  caracteristicas: {
    fortaleza: { label: "Fortaleza", pista: "Aguante, fuerza bruta y resistencia" },
    reflejos: { label: "Reflejos", pista: "Coordinación, reacción y gracilidad" },
    voluntad: { label: "Voluntad", pista: "Presencia, confianza y aplomo" },
    intelecto: { label: "Intelecto", pista: "Inteligencia, razonamiento y astucia" }
  },
  // (23)
  dificultades: ["Fácil", "Media", "Difícil", "Muy difícil", "Extremadamente difícil"],
  // (30)
  encrucijadas: ["Ninguna", "Seria", "Grave", "Muy grave"],
  // (30)
  moralidad: [
    [9, "Actúa por el bien universal, aunque tenga que sacrificarse por cualquiera"],
    [7, "Resiste las tentaciones y somete sus deseos a su código moral"],
    [5, "Hace el bien casi siempre, con alguna transgresión menor"],
    [3, "Distingue el bien del mal, pero actúa según la situación"],
    [1, "Se salta su propio código para sacar beneficio"],
    [0, "Ha tocado fondo: solo le importa su propio beneficio"]
  ],
  // (32)
  tentaciones: ["Retozar con un ligue", "Aceptar el festín de un mafioso", "Un negocio demasiado bueno", "Acostarse con una celebridad", "Mucho dinero sin dueño"],
  // (35)
  instinto: ["Consecuencias negativas a largo plazo", "Consecuencias a corto o medio plazo", "Una paliza o una humillación social grave", "Peligro grave e inminente, propio o de seres queridos"],
  // (51)
  seduccion: ["Pasar el rato juntos", "Engañar a su pareja actual", "Un delito menor o dejar a su pareja", "Robar a alguien peligroso", "Asesinar"],
  // (42)
  alcances: {
    inmediato: { label: "Inmediato", distancia: "menos de 3 m", defensa: 0 },
    corto: { label: "Corto", distancia: "3 a 20 m", defensa: 1 },
    medio: { label: "Medio", distancia: "21 a 50 m", defensa: 2 },
    largo: { label: "Largo", distancia: "51 a 200 m", defensa: 3 }
  },
  // (44)
  peligrosidad: ["", "Baja", "Media", "Alta", "Muy alta"],
  peligros: {
    fuego: { label: "Fuego", caracteristica: "reflejos", grados: ["Exposición menor", "Exposición media", "Exposición grande", "Exposición total"] },
    explosion: { label: "Explosión", caracteristica: "reflejos", grados: ["Bomba pequeña", "Cartucho de dinamita", "Coche bomba", "Explosión de una gasolinera"] },
    caida: { label: "Caída", caracteristica: "reflejos", grados: ["3 m", "6 m", "9 m", "12 m"] },
    veneno: { label: "Veneno", caracteristica: "fortaleza", grados: ["Víbora", "Cicuta", "Cianuro", "Toxina botulínica"] }
  },
  danoPeligro: [6, 8, 10, 12],
  // (45)
  salud: ["Sano", "Magullado", "Herido", "Malherido", "Moribundo"],
  notaSalud: ["", "", "1 fallo extra", "2 fallos extra", "Sin actuar"],
  heridas: ["Ninguna", "Leve", "Seria", "Grave", "Mortal"],
  // (47) por nivel de salud
  recuperacion: [null, { tiempo: "un día", dificultad: 0 }, { tiempo: "una semana", dificultad: 1 }, { tiempo: "un mes", dificultad: 2 }],
  // (52-53)
  intimidar: [
    { clave: "superior", label: "Físicamente superior (2 o más de Fortaleza)", mod: -1 },
    { clave: "inferior", label: "Físicamente inferior (2 o más de Fortaleza)", mod: 1 },
    { clave: "famaBuena", label: "Reputación a su favor", mod: -1 },
    { clave: "famaMala", label: "Reputación en su contra", mod: 1 },
    { clave: "numero", label: "Lo superan en número", mod: 1 },
    { clave: "armasEllos", label: "Lo superan en armamento", mod: 1 },
    { clave: "armasEl", label: "Supera en armamento", mod: -1 }
  ],
  // (48)
  distancias: ["Corta", "Media", "Larga", "Muy larga"],
  signos: { positivo: "Positivo", negativo: "Negativo" },
  duraciones: { siguiente: "Siguiente acción relacionada", escena: "Resto de la escena", permanente: "Hasta que se quite" },
  impulsos: ["furia", "dureza", "escurridizo", "amenazador", "embelesar", "felino", "corazonada", "impetu"],
  tiposItem: {
    rasgo: "Rasgo", hito: "Hito", complicacion: "Complicación", aspecto: "Aspecto temporal",
    arma: "Arma", proteccion: "Protección", posesion: "Posesión", impulso: "Impulso"
  }
};

/** Modos de tirada que se ofrecen en el diálogo. */
export const MODOS = {
  desafio: { titulo: "Desafío" },
  enfrentamiento: { titulo: "Enfrentamiento", opuesto: true },
  respuesta: { titulo: "Enfrentamiento" },
  ataque: { titulo: "Ataque", fija: "reflejos" },
  tentacion: { titulo: "Tentación", fija: "voluntad" },
  redencion: { titulo: "Redención", fija: "voluntad" },
  instinto: { titulo: "Instinto", fija: "conciencia" },
  intimidacion: { titulo: "Intimidación", fija: "voluntad", opuesto: true },
  seduccion: { titulo: "Seducción", fija: "voluntad", opuesto: true },
  peligro: { titulo: "Fuente de daño" },
  auxilios: { titulo: "Primeros auxilios", fija: "intelecto" },
  recuperacion: { titulo: "Prueba de recuperación", fija: "fortaleza" }
};

registraDatos({ BS, MODOS });
