// Comprueba que existen todos los ficheros del manifiesto, las plantillas y los iconos que se citan.
import fs from "node:fs";
import Handlebars from "handlebars";
const m = JSON.parse(fs.readFileSync("system.json", "utf8"));
const faltan = [...m.esmodules, ...m.styles, ...m.languages.map(l => l.path), m.license, ...m.packs.map(p => p.path.replace("packs/", "packs-src/"))].filter(f => !fs.existsSync(f));
const texto = d => fs.readdirSync(d, { withFileTypes: true }).map(e => (e.isDirectory() ? texto(`${d}/${e.name}`) : fs.readFileSync(`${d}/${e.name}`, "utf8"))).join("\n");
const js = texto("module");
for (const [, t] of js.matchAll(/pintar\("([\w-]+)"|templates\/([\w-]+)\.hbs/g)) if (t && !fs.existsSync(`templates/${t}.hbs`)) faltan.push(`templates/${t}.hbs`);
for (const [, i] of (texto("packs-src") + js).matchAll(/assets\/iconos\/([\w-]+)\.svg/g)) if (!fs.existsSync(`assets/iconos/${i}.svg`)) faltan.push(`icono ${i}`);
for (const [, u] of fs.readFileSync("styles/blacksad.css", "utf8").matchAll(/url\("\.\.\/([^"]+)"\)/g)) if (!fs.existsSync(u)) faltan.push(u);
for (const t of fs.readdirSync("templates")) Handlebars.precompile(fs.readFileSync(`templates/${t}`, "utf8"));
// Cada acción de las plantillas tiene quien la atienda.
const hbs = texto("templates");
for (const [, a] of hbs.matchAll(/data-action="(\w+)"/g)) if (!new RegExp(`\\b${a}\\b\\s*[:(,}]`).test(js)) faltan.push(`acción ${a}`);
for (const [, a] of hbs.matchAll(/data-bs="(\w+)"/g)) if (a !== "elegir" && !new RegExp(`(async )?\\b${a}\\b\\s*[:(]`).test(js)) faltan.push(`botón ${a}`);
if (faltan.length) { console.error("Faltan:", [...new Set(faltan)].join(", ")); process.exit(1); }
console.log("Manifiesto, plantillas, iconos y acciones en orden");
