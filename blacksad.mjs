import { BS, ID, RUTA } from "./module/config.mjs";
import { EscenarioData, ITEMS, PersonajeData, SecundarioData } from "./module/datos.mjs";
import { BSActor, BSItem } from "./module/actor.mjs";
import { BSCombat, vestirRastreador } from "./module/combate.mjs";
import { abrirTirada, alActualizarMensaje, alCrearMensaje, miPersonaje, prepararMensaje } from "./module/tirada.mjs";
import { HojaEscenario, HojaObjeto, HojaPersonaje } from "./module/hojas.mjs";
import { abrirPanel, refrescarPanel } from "./module/director.mjs";
import { alImportarActor, buscarRetratos, importarRetratos } from "./module/retratos.mjs";
import { registrarSoporte } from "./module/soporte.mjs";
import { t, D } from "./module/i18n.mjs";

registrarSoporte({ id: ID, tipo: "system", titulo: D("blacksad.Datos._.Blacksad", "Blacksad"), repo: "https://github.com/elfonochasis/foundryvtt_blacksad" });

Hooks.once("init", () => {
  game.blacksad = { abrirPanel, abrirTirada, tirarArma, config: BS };

  CONFIG.Actor.documentClass = BSActor;
  CONFIG.Item.documentClass = BSItem;
  CONFIG.Combat.documentClass = BSCombat;
  Object.assign(CONFIG.Actor.dataModels, { personaje: PersonajeData, secundario: SecundarioData, escenario: EscenarioData });
  Object.assign(CONFIG.Item.dataModels, ITEMS);

  const { DocumentSheetConfig } = foundry.applications.apps;
  const hoja = (doc, clase, types, label) => DocumentSheetConfig.registerSheet(doc, ID, clase, { types, makeDefault: true, label });
  hoja(Actor, HojaPersonaje, ["personaje", "secundario"], t("blacksad.UI.BlacksadPersonaje"));
  hoja(Actor, HojaEscenario, ["escenario"], t("blacksad.UI.BlacksadEscenario"));
  hoja(Item, HojaObjeto, Object.keys(ITEMS), t("blacksad.UI.BlacksadObjeto"));

  const mundo = (clave, initial) => game.settings.register(ID, clave, { scope: "world", config: false, type: Object, default: initial, onChange: refrescarPanel });
  mundo("escena", { nombre: "", concepto: "", descriptores: [] });
  mundo("persecucion", { activa: false });
  mundo("prolongada", { activa: false });
  game.settings.register(ID, "retratos", { scope: "world", config: false, type: Array, default: [] });
  game.settings.registerMenu(ID, "importarRetratos", {
    name: t("blacksad.UI.RetratosDelManual"), label: t("blacksad.UI.ElegirPdf"), icon: "fa-solid fa-image-portrait", restricted: true,
    hint: t("blacksad.UI.RecortaDeTuPropioPdfLos"),
    type: class extends foundry.applications.api.ApplicationV2 { async render() { importarRetratos(); return this; } }
  });
  game.settings.register(ID, "complementariosA1", {
    scope: "world", config: true, type: Boolean, default: false,
    name: t("blacksad.UI.LosExitosComplementariosHacen1Punto"),
    hint: t("blacksad.UI.ElImpulsoFuriaPag36Da")
  });

  return foundry.applications.handlebars.loadTemplates([`${RUTA}/templates/lista-items.hbs`]);
});

Hooks.on("renderChatMessageHTML", prepararMensaje);
Hooks.on("createChatMessage", alCrearMensaje);
Hooks.on("updateChatMessage", alActualizarMensaje);
// Al aplicar o deshacer un daño, la tirada de la que salió vuelve a pintarse para marcar su botón.
const repintaTirada = m => { const origen = game.messages.get(m.flags?.blacksad?.dano?.tirada); if (origen) ui.chat?.updateMessage?.(origen); };
Hooks.on("createChatMessage", repintaTirada);
Hooks.on("updateChatMessage", repintaTirada);
Hooks.on("renderCombatTracker", vestirRastreador);
Hooks.on("updateActor", refrescarPanel);
Hooks.on("preCreateActor", alImportarActor);
Hooks.once("ready", buscarRetratos);

Hooks.on("getSceneControlButtons", controles => {
  const tokens = controles.tokens;
  if (!tokens?.tools) return;
  tokens.tools.blacksadCaso = { name: "blacksadCaso", title: t("blacksad.UI.MesaDelCaso"), icon: "fa-solid fa-folder-open", order: 90, button: true, visible: true, onChange: () => abrirPanel() };
});

/** Usa un arma desde la barra de macros. */
function tirarArma(nombre) {
  const actor = miPersonaje();
  const arma = actor?.items.find(i => i.type === "arma" && i.name === nombre);
  if (!arma) return ui.notifications.warn(t("blacksad.UI.TuPersonajeNoLlevaNombre", { nombre }));
  return abrirTirada(actor, { modo: "ataque", arma });
}

function tirarRasgo(nombre) {
  const actor = miPersonaje();
  const r = actor?.items.find(i => i.type === "rasgo" && i.name === nombre);
  if (!r) return ui.notifications.warn(t("blacksad.UI.TuPersonajeNoTieneElRasgo", { nombre }));
  return abrirTirada(actor, { caracteristica: r.system.caracteristica, rasgo: r.id });
}
Hooks.once("setup", () => { game.blacksad.tirarRasgo = tirarRasgo; });

// Arrastrar un arma o un rasgo a la barra crea su macro.
Hooks.on("hotbarDrop", (barra, datos, hueco) => {
  if (datos.type !== "Item") return;
  const item = fromUuidSync(datos.uuid);
  const funcion = { arma: "tirarArma", rasgo: "tirarRasgo" }[item?.type];
  if (!funcion) return;
  Macro.implementation.create({ name: item.name, type: "script", img: item.img, command: `game.blacksad.${funcion}(${JSON.stringify(item.name)});` })
    .then(m => game.user.assignHotbarMacro(m, hueco));
  return false;
});
