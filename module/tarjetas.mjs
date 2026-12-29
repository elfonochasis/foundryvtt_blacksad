import { BS, ID, RUTA } from "./config.mjs";

export const pintar = (plantilla, datos) => foundry.applications.handlebars.renderTemplate(`${RUTA}/templates/${plantilla}.hbs`, datos);

const hablante = actor => ChatMessage.getSpeaker(actor ? { actor } : {});

/** Tarjeta breve, como un texto de apoyo del cómic. */
export async function nota(actor, titulo, cuerpo, { clase = "", pag = null, flags = {}, botones = [], ...extra } = {}) {
  const content = await pintar("nota", { titulo, cuerpo, clase, pag, botones });
  return ChatMessage.create({ speaker: hablante(actor), content, flags: { [ID]: { nota: true, ...flags } }, ...extra });
}

const datosDano = (actor, d) => ({
  ...d, actor: { nombre: actor.name, img: actor.img },
  herido: d.grado > 0, nombreHerida: BS.heridas[d.grado].toLowerCase(),
  salud: BS.salud[actor.system.salud].toLowerCase(), aguante: actor.system.aguante,
  resistencia: actor.system.resistencia.value, max: actor.system.resistencia.max,
  inconsciente: actor.system.resistencia.value <= 0
});

export async function tarjetaDano(actor, d) {
  return ChatMessage.create({
    speaker: hablante(actor),
    content: await pintar("dano", datosDano(actor, d)),
    flags: { [ID]: { dano: { ...d, uuid: actor.uuid } } }
  });
}

export async function repintarDano(mensaje, actor, d) {
  return mensaje.update({ content: await pintar("dano", datosDano(actor, d)), [`flags.${ID}.dano`]: d });
}
