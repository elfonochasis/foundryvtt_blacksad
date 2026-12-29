// Pinta las plantillas reales con datos de los compendios y hace las capturas de docs/capturas/.
// Uso: node tools/capturas.mjs [carpeta]   (necesita Playwright con Chromium; rutas opcionales en PLAYWRIGHT, CHROMIUM y FA (Font Awesome))
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
import { cargar, director, leerPack, pintar, pulsar as pulsarBoton, simulador as sim } from "../tests/simulador.mjs";

const raiz = path.resolve(new URL("..", import.meta.url).pathname);
const salida = path.resolve(process.argv[2] ?? `${raiz}/docs/capturas`);
fs.mkdirSync(salida, { recursive: true });
const { chromium } = createRequire(process.env.PLAYWRIGHT ?? import.meta.url)("playwright");

const B = await cargar();
game.packs.set("blacksad.impulsos", { getDocuments: async () => leerPack("impulsos").map(d => new B.BSItem(d)) });
const icon = leerPack("iconicos");
const sec = leerPack("secundarios");
const crear = (n, pack) => new B.BSActor(structuredClone(pack.find(x => x.name === n)));
const armas = leerPack("armas");
const v = (o = {}) => ({ rasgo: "", caracteristica: "intelecto", dificultad: 0, tension: 0, extra: 0, autos: 0, equipo: 0, intimidar: [], visibilidad: "public", ...o });
const pulsar = (m, ...r) => pulsarBoton(B.prepararMensaje, m, ...r);
const T = m => m.getFlag("blacksad", "tirada");

// Lo que el CSS de Foundry aplica a formularios y ventanas, para ver que las hojas aguantan.
const nucleo = `@layer core { *{box-sizing:border-box} body{margin:0;background:#3b3d40;font:14px Signika,sans-serif;color:#eee}
 button{display:flex;align-items:center;justify-content:center;gap:4px;height:32px;width:100%;padding:0 8px;background:#333;color:#eee;border:1px solid #777;border-radius:4px;font-size:14px;line-height:1}
 input[type=text],input[type=number],select{height:32px;width:100%;padding:0 8px;background:rgba(0,0,0,.2);color:#eee;border:1px solid #777;border-radius:4px}
 h1,h2,h3{margin:0 0 .5rem;font-weight:bold;border-bottom:1px solid #999} ul,ol{margin:.5em 0;padding-left:20px} li{margin-bottom:.5em} p{margin:.5em 0} img{border:1px solid #000;max-width:100%} table{border:1px solid #888;background:rgba(0,0,0,.1);width:100%;margin:.5rem 0} tr:nth-child(even){background:rgba(0,0,0,.1)} fieldset{border:1px solid #999;border-radius:4px;padding:8px}
 .application{display:flex;flex-direction:column;position:relative;border-radius:6px} .window-header{display:flex;align-items:center;height:36px;padding:0 8px;flex:none} .window-title{flex:1} .window-content{flex:1;display:flex;flex-direction:column;padding:16px;overflow:hidden;min-height:0} .dialog-content{} .form-footer{display:flex}
 .chat{width:300px;display:grid;gap:10px;align-content:start} .chat-message{background:#e2ded1;color:#222;padding:8px;border-radius:4px;font-size:14px} }`;
const css = `<link rel="stylesheet" href="/styles/blacksad.css"><link rel="stylesheet" href="/fa/css/all.min.css">`;
const url = h => h.replaceAll("systems/blacksad/", "/");
const ventana = (clases, titulo, cuerpo, w, h) => `<div class="application ${clases}" style="width:${w}px;${h ? `height:${h}px` : ""}"><header class="window-header"><h4 class="window-title" style="margin:0">${titulo}</h4><button class="header-control" style="width:24px"><i class="fa-solid fa-xmark"></i></button></header><section class="window-content">${cuerpo}</section></div>`;
const parte = h => `<div data-application-part="hoja">${h}</div>`;
const dialogo = (o, w = 460) => ventana("dialog bs-dialogo blacksad", o.window.title, `<form class="dialog-form"><div class="dialog-content standard-form">${o.content}</div><footer class="form-footer">${o.buttons.map(b => `<button type="button" data-action="${b.action}" ${b.default ? "autofocus" : ""}><i class="${b.icon ?? ""}"></i><span>${b.label}</span></button>`).join("")}</footer></form>`, w);

// Por HTTP: Chromium no deja usar máscaras SVG desde file://.
const servidor = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split("?")[0]);
  const f = u.startsWith("/fa/") ? path.join(process.env.FA ?? raiz, u.slice(3)) : u.startsWith("/_") ? salida + u : raiz + u;
  if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "content-type": { ".css": "text/css", ".svg": "image/svg+xml", ".html": "text/html", ".webp": "image/webp", ".woff2": "font/woff2" }[path.extname(f)] ?? "application/octet-stream" });
  r.end(fs.readFileSync(f));
}).listen(0);
const base = `http://127.0.0.1:${servidor.address().port}`;
const nav = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
async function foto(nombre, html, ancho, alto, antes) {
  const p = await nav.newPage({ viewport: { width: ancho, height: alto }, deviceScaleFactor: 1.5 });
  const f = `${salida}/_${nombre}.html`;
  fs.writeFileSync(f, `<!doctype html><meta charset="utf-8"><style>${nucleo}</style>${css}<body>${url(html)}`);
  await p.goto(`${base}/_${nombre}.html`);
  await p.waitForTimeout(350);
  await antes?.(p);
  // Texto cortado o desbordado
  const malos = await p.evaluate(() => [...document.querySelectorAll(".blacksad *, .blacksad-chat *")].filter(e => e.scrollWidth > e.clientWidth + 2 && e.clientWidth && !["auto", "scroll"].includes(getComputedStyle(e).overflowX) && getComputedStyle(e).display !== "inline" && !e.matches("select, .bs-cabecera, .bs-circulo, .bs-resultado")).map(e => `${e.tagName}.${e.className}: ${(e.value ?? e.textContent).trim().slice(0, 40)}`));
  if (malos.length) console.log(nombre, "desborda:", [...new Set(malos)].slice(0, 6));
  await p.screenshot({ path: `${salida}/${nombre}.jpg`, type: "jpeg", quality: 84, fullPage: true });
  await p.close();
  fs.unlinkSync(f);
}

const hoja = async (actor, edicion) => { const h = new B.HojaPersonaje(actor); h._edicion = edicion ?? null; return parte(pintar("templates/personaje.hbs", await h._prepareContext({}))); };

/* Personaje a dos alturas de la página */
const brandon = crear("Brandon Chandler", icon);
await brandon.createEmbeddedDocuments("Item", [armas.find(a => a.name === "Revólver .38"), armas.find(a => a.name === "Escopeta del 12"), armas.find(a => a.name === "Chaqueta de cuero"),
  { name: "Conduciendo al borde de un desfiladero", type: "aspecto", system: { signo: "negativo", duracion: "siguiente" } }, { name: "Irresistible", type: "aspecto", system: { signo: "positivo", duracion: "permanente" } }].map(x => ({ ...x, _id: undefined })));
await foto("hoja", ventana("blacksad bs-hoja bs-personaje", "Brandon Chandler", await hoja(brandon), 800, 860), 800, 860);
await foto("hoja-abajo", ventana("blacksad bs-hoja bs-personaje", "Brandon Chandler", await hoja(brandon), 800, 860), 800, 860, p => p.evaluate(() => { document.querySelector(".bs-pagina").scrollTop = 1e4; }));

/* La tinta avanza al perder Conciencia */
const chad = crear("Ribs", icon);
await chad.recibirDano(13);
await foto("hoja-conciencia-baja", ventana("blacksad bs-hoja bs-personaje", "Ribs", await hoja(chad), 800, 860), 800, 860);

const nuevo = new B.BSActor({ name: "", type: "personaje", img: "systems/blacksad/assets/iconos/act-personaje.svg", system: { especie: "Border collie", caracteristicas: { fortaleza: { value: 2 }, reflejos: { value: 3 }, voluntad: { value: 3 }, intelecto: { value: 2 } } }, items: [{ name: "Corredor de fondo", type: "rasgo", system: { caracteristica: "fortaleza", valor: 2 } }, { name: "Se crio en un orfanato ruso", type: "hito", system: {} }] });
await foto("creacion", ventana("blacksad bs-hoja bs-personaje", "Personaje nuevo", await hoja(nuevo), 800, 860), 800, 860);
await foto("estrecha", ventana("blacksad bs-hoja bs-personaje", "John Blacksad", await hoja(crear("John Blacksad", icon)), 480, 860), 480, 860);
await foto("secundario", ventana("blacksad bs-hoja bs-personaje", "Militar de permiso", await hoja(crear("Militar de permiso", sec)), 800, 760), 800, 760);

/* Escenario y objetos */
const lugar = new B.BSActor(leerPack("escenarios").find(e => e.name === "La Iguana"));
const arma = new B.BSItem({ ...armas.find(a => a.name === "Revólver .38"), _id: undefined });
const ctx = async (H, d) => new H(d)._prepareContext({});
await foto("escenario-y-objeto", `<div style="display:flex;gap:16px;align-items:start">${ventana("blacksad bs-hoja bs-escenario", "La Iguana", parte(pintar("templates/escenario.hbs", await ctx(B.HojaEscenario, lugar))), 540, 520)}${ventana("blacksad bs-hoja bs-objeto", "Revólver .38", parte(pintar("templates/objeto.hbs", await ctx(B.HojaObjeto, arma))), 440, 420)}</div>`, 996, 520);

/* Chat */
const john = crear("John Blacksad", icon); const ribs = crear("Ribs", icon); const weekly = crear("Weekly", icon);
const blanco = (a, n) => { director.targets.clear(); if (a) director.targets.add({ actor: a, name: n ?? a.name, document: { uuid: a.uuid } }); };
const tirar = async (a, o, val, dados) => { sim.respuestas.push(val); sim.dados.push(...dados); return B.abrirTirada(a, o); };
const abierta = await tirar(john, { caracteristica: "intelecto" }, v({ rasgo: john.items.find(i => i.name === "Seguir pistas").id, dificultad: 1, asunto: "Registrar el apartamento", tension: 1 }), [3, 2, 5, 4, 1, 3]);
blanco(ribs);
const golpe = await tirar(john, { modo: "ataque" }, v({ defensa: "2", alcance: "inmediato", rasgo: john.items.find(i => i.name === "Pelea callejera").id }), [3, 5, 6, 4, 6, 1]);
await pulsar(golpe, "mejor"); await pulsar(golpe, "cerrar");
await ribs.recibirDano(T(golpe).dano + 6, { origen: "Sin armas" });
const herida = game.messages.contents.at(-1);
blanco(weekly);
const reto = await tirar(ribs, { modo: "intimidacion" }, v({ intimidar: ["superior"] }), [4, 5, 2, 2, 6, 3]);
await pulsar(reto, "cerrar");
sim.respuestas.push(v({ caracteristica: "voluntad" })); sim.dados.push(4, 2, 3, 2, 1, 3);
await pulsar(reto, "oponerse");
const respuesta = game.messages.contents.find(m => T(m)?.contra === reto.id);
await pulsar(respuesta, "cerrar");
await john.activarImpulso(new B.BSItem({ ...leerPack("impulsos").find(i => i.name === "Furia"), _id: undefined }));
const impulso = game.messages.contents.at(-1);
sim.dados.push(6); sim.respuestas.push(1);
await B.abrirEncrucijada(weekly);
const cruce = game.messages.contents.at(-1);
const msg = m => `<li class="chat-message blacksad-chat" style="list-style:none"><div class="message-content">${m._source.content}</div></li>`;
await foto("chat", `<div style="display:flex;gap:18px;padding:16px;align-items:start">${[[abierta, impulso], [golpe, herida], [respuesta, cruce]].map(c => `<ol class="chat" style="padding:0;margin:0">${c.map(msg).join("")}</ol>`).join("")}</div>`, 970, 600);

/* Diálogos: la vista previa la pinta el propio sistema en el navegador; aquí se deja resuelta */
blanco(ribs);
sim.respuestas.push(null);
await B.abrirTirada(brandon, { modo: "ataque", arma: brandon.items.find(i => i.name === "Revólver .38") });
const reserva = `<span class="bs-reserva-dados">${"<span class='bs-dado accion'></span>".repeat(3)}<span class="bs-dado tension"></span>${"<span class='bs-dado complementario'></span>".repeat(2)}</span><span class="bs-reserva-fallos">2 fallos en contra</span>`;
const d1 = dialogo(sim.ultimoDialogo).replace(/data-reserva aria-live="polite">/, m => m + reserva);
await game.settings.set("blacksad", "escena", { nombre: lugar.name, concepto: lugar.system.concepto, descriptores: lugar.system.descriptores });
sim.respuestas.push(null);
await pulsar(abierta, "activar", {}, [0, 1]);
const d2 = dialogo(sim.ultimoDialogo);
sim.respuestas.push(null);
blanco(weekly);
await B.abrirTirada(john, { modo: "intimidacion" });
const d3 = dialogo(sim.ultimoDialogo).replace(/data-reserva aria-live="polite">/, m => m + reserva.replace("<span class=\"bs-dado tension\"></span>", "<span class='bs-dado complementario'></span>").replace("2 fallos en contra", "Sin fallos en contra"));
await foto("dialogos", `<div style="display:flex;gap:18px;padding:16px;align-items:start">${d1}${d2}${d3}</div>`, 1450, 560, p => p.evaluate(() => { const r = document.querySelector("input[name=tension][value='1']"); if (r) r.checked = true; }));

/* Mesa del caso */
for (const a of [brandon, john, weekly]) a.dueno = director;
await game.settings.set("blacksad", "persecucion", { activa: true, perseguidor: john.uuid, perseguido: ribs.uuid, distancia: 2, vehiculo: true, fin: null });
await game.settings.set("blacksad", "prolongada", { activa: true, nombre: "Sacar a Liebber del aparcamiento", meta: 5, exitos: 3, intentos: 2, limite: 4 });
const { PanelCaso } = await import("../module/director.mjs");
await foto("mesa-del-caso", ventana("blacksad bs-hoja bs-panel", "Mesa del caso", parte(pintar("templates/panel.hbs", await new PanelCaso()._prepareContext())), 520, 900), 520, 900);
await nav.close();
servidor.close();
