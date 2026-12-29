/**
 * Retratos del manual. El sistema no los distribuye: el director elige su PDF y se recortan
 * en su navegador a una carpeta de datos que comparten todos sus mundos.
 */
import { ID, RUTA } from "./config.mjs";

const CARPETA = "blacksad-retratos";
const PAGINAS = 172;
/** [página del PDF, x, y, ancho, alto] en puntos. Aquí no hay imágenes, solo dónde están. */
const RECORTES = {
  "Brandon Chandler": [21, 58, 135, 163, 279],
  "John Blacksad": [120, 16, 66, 183, 317], "Cotten": [121, 409, 66, 183, 130], "Agente Cougar": [122, 16, 65, 183, 191],
  "Agente Coyote": [123, 409, 66, 183, 317], "James Raymond Gallo": [124, 15, 66, 183, 153], "Abraham Greenberg": [125, 410, 66, 183, 153],
  "Miss Grey": [126, 15, 66, 183, 215], "Hans Karup": [127, 410, 66, 183, 187], "Jezabel Karup": [128, 15, 66, 183, 179],
  "Ted Leeman": [129, 410, 66, 183, 158], "Luanne": [130, 16, 66, 183, 158], "Alma Mayer": [131, 410, 66, 183, 227],
  "Jake Ostiombe": [132, 15, 66, 183, 158], "Ribs": [133, 409, 190, 182, 192], "Comisario Smirnov": [134, 15, 66, 183, 176],
  "Dinah Smith": [135, 409, 66, 183, 206], "Weekly": [136, 15, 66, 183, 155], "Natalia Wilford": [137, 410, 66, 183, 188]
};
const slug = n => n.toLowerCase().replace(/[^a-z]+/g, "-");
const Archivos = () => foundry.applications.apps.FilePicker.implementation;

const lienzo = (w, h) => Object.assign(document.createElement("canvas"), { width: Math.round(w), height: Math.round(h) });
const webp = (c, nombre) => new Promise(r => c.toBlob(b => r(new File([b], nombre, { type: "image/webp" })), "image/webp", 0.88));

/** Entrega el retrato completo y una cara cuadrada para el token. Devuelve cuántos ha sacado, o null si no es el manual. */
export async function extraer(archivo, alHallar) {
  const lib = await import("../lib/pdfjs/pdf.min.mjs");
  lib.GlobalWorkerOptions.workerSrc = new URL("../lib/pdfjs/pdf.worker.min.mjs", import.meta.url).href;
  const url = URL.createObjectURL(archivo);
  const tarea = lib.getDocument({ url, verbosity: 0 });
  try {
    const pdf = await tarea.promise;
    if (pdf.numPages !== PAGINAS) return null;
    const escala = 3;
    let n = 0;
    for (const [nombre, [pagina, x, y, w, h]] of Object.entries(RECORTES)) {
      const p = await pdf.getPage(pagina);
      const vista = p.getViewport({ scale: escala });
      const c = lienzo(vista.width, vista.height);
      await p.render({ canvasContext: c.getContext("2d"), canvas: c, viewport: vista }).promise;
      // Dos puntos menos por lado, para dejar fuera el marco de la viñeta.
      const [sx, sy, sw, sh] = [x + 2, y + 2, w - 4, h - 4].map(v => v * escala);
      const entero = lienzo(sw, sh);
      entero.getContext("2d").drawImage(c, sx, sy, sw, sh, 0, 0, sw, sh);
      const lado = Math.min(sw, sh);
      const cara = lienzo(400, 400);
      cara.getContext("2d").drawImage(c, sx + (sw - lado) / 2, sy, lado, lado, 0, 0, 400, 400);
      await alHallar(nombre, [await webp(entero, `${slug(nombre)}.webp`), await webp(cara, `${slug(nombre)}-cara.webp`)], ++n / Object.keys(RECORTES).length);
      p.cleanup();
    }
    return n;
  } finally {
    await tarea.destroy();
    URL.revokeObjectURL(url);
  }
}

const deIcono = img => !img || img.startsWith(`${RUTA}/assets/iconos/`);

/** Cambios que ponen el retrato a un actor que aún lleva el icono por defecto. */
function cambiosDe(nombre, img) {
  if (!RECORTES[nombre] || !deIcono(img) || !game.settings.get(ID, "retratos").includes(slug(nombre))) return null;
  const ruta = `${CARPETA}/${slug(nombre)}`;
  return { img: `${ruta}.webp`, "prototypeToken.texture.src": `${ruta}-cara.webp` };
}

export function alImportarActor(actor) {
  const c = cambiosDe(actor.name, actor._source.img);
  if (c) actor.updateSource(c);
}

export function vestirIndice() {
  for (const e of game.packs.get(`${ID}.iconicos`)?.index ?? []) e.img = cambiosDe(e.name, e.img)?.img ?? e.img;
}

export async function importarRetratos() {
  const archivo = await foundry.applications.api.DialogV2.wait({
    window: { title: "Retratos del manual" }, classes: ["blacksad", "bs-dialogo"], position: { width: 440 }, rejectClose: false,
    content: `<p>Elige tu PDF de Blacksad: Juego de Rol. Los retratos de los personajes icónicos se recortan en este ordenador y se guardan en tu carpeta de datos, para todos tus mundos.</p>
      <label class="bs-campo"><span>Archivo PDF</span><input type="file" name="pdf" accept="application/pdf"></label>`,
    buttons: [{ action: "ok", label: "Importar", default: true, callback: (ev, b) => b.form.elements.pdf.files[0] ?? null }]
  });
  if (!(archivo instanceof File)) return;
  await Archivos().createDirectory("data", CARPETA).catch(() => { /* ya existe */ });
  const hechos = new Set(game.settings.get(ID, "retratos"));
  const aviso = ui.notifications.info("Abriendo el manual", { progress: true });
  try {
    const n = await extraer(archivo, async (nombre, ficheros, pct) => {
      for (const f of ficheros) if (!(await Archivos().upload("data", CARPETA, f, {}, { notify: false }))?.path) throw new Error(`No se pudo guardar ${f.name}. Comprueba que tu usuario puede subir archivos.`);
      hechos.add(slug(nombre));
      aviso.update({ pct, message: nombre });
    });
    if (n === null) return ui.notifications.warn(`${archivo.name} no parece el manual: se esperaban ${PAGINAS} páginas.`);
    await game.settings.set(ID, "retratos", [...hechos]);
    for (const a of game.actors) { const c = cambiosDe(a.name, a._source.img); if (c) await a.update(c); }
    vestirIndice();
    ui.notifications.info(`${n} retratos listos. Los personajes icónicos del compendio ya los llevan al importarlos.`);
  } catch (err) {
    console.error("Blacksad |", err);
    ui.notifications.error(err.message);
  } finally {
    ui.notifications.remove?.(aviso);
  }
}

/** En un mundo nuevo se aprovecha lo que ya se importó en otro. */
export async function buscarRetratos() {
  if (game.user === game.users.activeGM && !game.settings.get(ID, "retratos").length) {
    const b = await Archivos().browse("data", CARPETA).catch(() => null);
    const ya = Object.keys(RECORTES).map(slug).filter(s => b?.files.some(f => f.endsWith(`/${s}.webp`)));
    if (ya.length) await game.settings.set(ID, "retratos", ya);
  }
  vestirIndice();
}
