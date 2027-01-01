[![ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/B0B83H7BQ)

# Blacksad · Foundry VTT

> **No oficial.** Sistema hecho por un aficionado, sin relación con la editorial. *Blacksad* y sus textos pertenecen a sus autores y editoriales; para jugar necesitas los manuales originales. El sistema lo recuerda al iniciar un mundo.

[![Última versión](https://img.shields.io/github/v/release/elfonochasis/foundryvtt_blacksad?label=versi%C3%B3n)](https://github.com/elfonochasis/foundryvtt_blacksad/releases/latest)
![Foundry v13–v14](https://img.shields.io/badge/Foundry-v13%20%E2%80%93%20v14-orange)
[![Descargas](https://img.shields.io/github/downloads/elfonochasis/foundryvtt_blacksad/total?label=descargas)](https://github.com/elfonochasis/foundryvtt_blacksad/releases)

Sistema no oficial para jugar a *Blacksad: Juego de Rol* (Nosolorol, 2015) en **Foundry VTT v14**, compatible con v13. Interfaz en español. Hace falta el manual.

![Hoja de personaje y tarjetas de chat](docs/capturas/portada.jpg)

## Instalación

En Foundry VTT: **Configuración → Sistemas de juego → Instalar sistema** y pega la URL de manifiesto:

```
https://github.com/elfonochasis/foundryvtt_blacksad/releases/latest/download/system.json
```

Cada commit en `main` publica una versión nueva y Foundry avisa de la actualización.

La [wiki](https://github.com/elfonochasis/foundryvtt_blacksad/wiki) explica cómo se usa el sistema en Foundry: la hoja, las tiradas, las herramientas del director y los ajustes.

## La hoja

Una sola página con desplazamiento vertical. Retrato, Resistencia, Salud y Moral se quedan a la vista mientras bajas. Los márgenes se llenan de tinta según cae la Conciencia. Las decisiones están en [`DESIGN.md`](DESIGN.md).

| Conciencia por los suelos | Creación de personaje |
|---|---|
| ![Hoja de Ribs](docs/capturas/hoja-conciencia-baja.jpg) | ![Creación](docs/capturas/creacion.jpg) |

- **Clic en una característica o un rasgo** para tirar. **Mayús+clic** tira sin diálogo.
- **Clic en un hito, la complicación o el rayo de un rasgo** para activarlo y añadir un elemento narrativo.
- **Resistencia:** escribe `-5` para restar, `+5` para sumar o un número para fijarla.
- **Creación guiada:** una tira indica qué falta (12 puntos, rasgos que cuadran con cada característica, cuatro hitos y complicación). Al terminar calcula Conciencia, Superación e Instinto, con el cambio de puntos que permite el manual.
- **Arrastra** armas y rasgos a la barra de macros.

## Tiradas

![Tarjetas de chat](docs/capturas/chat.jpg)

La tarjeta se queda abierta hasta que pulsas **Dar por buena**. Mientras tanto puedes:

- Elegir dados y **activar un aspecto** para repetirlos: gasta Superación y los 6 cuentan doble.
- **Aplicar el rasgo**: el sistema reparte los puntos de la mejor forma, o los mueves tú con las flechas.
- **Activar en contra**: el director, o un jugador pagando Superación, obliga a repetir dados. El perjudicado gana su punto. Si es su complicación, elige entre encajarla o sobreponerse.

La cancelación de éxitos, el resultado, la pérdida de Conciencia por los dados de tensión y el resto de consecuencias salen solos al cerrar.

![Diálogos](docs/capturas/dialogos.jpg)

También están automatizados: enfrentamientos (el rival pulsa **Oponerse**), apoyos, acciones conjuntas y prolongadas, ataques con alcance medido en el mapa, daño con Protección, heridas, primeros auxilios, recuperación, tentaciones, encrucijadas morales, redención, Instinto y sus ocho impulsos, intimidación, seducción, fuego, caídas, explosiones y venenos.

## Combate por páginas y viñetas

Iniciativa fija, con ventaja para los personajes principales en los empates. En el rastreador hay botones para **adelantarse** (1 Superación), **retrasarse** y marcar a los **sorprendidos**, que no tienen viñeta en la primera página.

## Mesa del caso

![Mesa del caso](docs/capturas/mesa-del-caso.jpg)

El botón de la carpeta, en los controles de token, abre un panel para toda la mesa:

- **Escenario:** suelta uno del compendio y sus descriptores pasan a ser aspectos que cualquiera puede activar.
- **Persecución** y **acción prolongada**, que avanzan solas con las tiradas.
- **Reparto:** estado de los personajes y entrega de puntos de Superación.
- **Nueva escena** y **nuevo volumen**: descanso, aspectos temporales y reinicio de Superación.

## Compendios

18 personajes icónicos y Brandon Chandler, 43 personajes secundarios, 43 escenarios con sus descriptores, rasgos, hitos y complicaciones de ejemplo, aspectos temporales, los ocho impulsos, armas y protecciones, y una pantalla del director con las tablas. Cada entrada indica su página del manual.

## Retratos del manual

El sistema no reparte ilustraciones. Si tienes el PDF, en **Configurar ajustes → Blacksad → Retratos del manual** se recortan de él los 19 retratos de los personajes icónicos, en tu ordenador, y se quedan en tu carpeta de datos para todos tus mundos.

## Cómo resuelve el sistema lo que el manual deja abierto

- **Superación por encima de la Conciencia:** la pág. 17 dice que no puede superarla y la 35, que sí. Se sigue la 35.
- **Éxitos complementarios y daño:** Furia (pág. 36) supone que solo hacen 1 punto, pero la regla de Daño (pág. 42) no lo dice. Por defecto hacen el daño normal; hay un ajuste para cambiarlo.
- **Balance cero:** en una tentación, el personaje no la supera. En Instinto, ni gana el punto ni queda bloqueado.
- **Fuerzas de flaqueza:** la mitad de la Resistencia perdida se redondea hacia arriba.
- **Moribundo:** el manual no da un máximo de Resistencia; se usa el de malherido.
- **Fallos por heridas:** se añaden a todas las tiradas menos a la de redención. Puedes cambiarlos en «Más opciones».

## Traducir

Todo el texto del sistema está en `lang/es.json`. Para traducirlo, copia ese archivo como `lang/xx.json` (con el código del idioma), traduce los textos sin tocar las claves ni lo que va entre llaves, como `{nombre}`, y añádelo a `languages` en `system.json`. Los pasos y detalles están en la [wiki](https://github.com/elfonochasis/foundryvtt_blacksad/wiki/Traducir). Las traducciones son bienvenidas como *pull request*.

## Soporte y otros sistemas

En **Configurar ajustes → Blacksad → Soporte y otros sistemas**, o en la sección **Soporte y comunidad** de la barra lateral:

- **Informar de un error:** abre una [incidencia en GitHub](https://github.com/elfonochasis/foundryvtt_blacksad/issues) o un correo con el diagnóstico ya relleno.
- **Más sistemas y módulos:** el catálogo del [recopilatorio](https://github.com/elfonochasis/recopilatorio_foundryvtt).
- **Apoyar el proyecto** en [Ko-fi](https://ko-fi.com/elfonochasis).

## Desarrollo

- `npm install`, `npm run packs` (compila `packs-src/`) y enlaza la carpeta como `Data/systems/blacksad`.
- `npm run check && npm test`: comprueba los ficheros y prueba las reglas con los ejemplos resueltos del manual, más una partida sobre un Foundry simulado. La acción de release no publica si algo falla.
- `npm run iconos`, `python3 tools/arte.py` y `node tools/capturas.mjs` regeneran iconos, texturas y capturas.

## Licencias

Código bajo MIT. *Blacksad: Juego de Rol* © Nosolorol Ediciones; *Blacksad* © Dargaud, Díaz Canales y Guarnido. No incluye ilustraciones del cómic ni del manual. Iconos de game-icons.net (CC BY 3.0) y tipografías libres: ver [`assets/CREDITOS.md`](assets/CREDITOS.md) y [`LICENSE.txt`](LICENSE.txt).
