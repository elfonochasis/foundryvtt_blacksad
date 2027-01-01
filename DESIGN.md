# Diseño

**El objeto:** una página de cómic entintada. La hoja oficial del juego, en blanco y negro, convertida en ficha viva.

- **La idea que manda:** la tinta de los márgenes avanza según cae la Conciencia. La página de Smirnov está limpia; la de Ribs se está cerrando sobre él. El margen crece con la tinta, así que nunca tapa texto.
- **Un solo color.** Todo es tinta (`#1c1c1d`) y papel (`#e9e8e5`), con un lavado (`#d2cfc3`) para filas alternas. El rojo (`#a3161a`) queda reservado para el peligro: dados de tensión, heridas y daño.
- **Los dados enseñan la reserva.** Cada característica son seis dados: los negros son de acción y los blancos, complementarios. Lo que ves es lo que vas a tirar.
- **Tipografía por oficio:** Smokum para nombres y resultados, Medula One para rótulos, Patrick Hand SC (rotulación de cómic) para lo que escribe el jugador y Tinos para leer.
- **Formas:** globos para las puntuaciones, viñetas de trazo irregular en el chat y títulos a la derecha sobre un brochazo, como en la hoja del manual. Sin esquinas redondeadas ni sombras de adorno. La luz de persiana sale solo en las cabeceras.
- **La foto del expediente.** El retrato es una foto con borde blanco, torcida, que pisa la cabecera y la página a la vez. Es la única pieza que rompe la retícula; el nombre, grande y en dos líneas si hace falta, ocupa lo que la foto deja libre. Los nombres largos bajan de cuerpo en vez de cortarse.
- **La ciudad tras la persiana.** Cada cabecera deja ver una obra distinta en dominio público, bajada a la tinta de la paleta: los rascacielos de Stieglitz en la hoja, las azoteas de Nevinson en los escenarios y su puente de Brooklyn en la mesa del caso. Siempre a la derecha, fundida hacia el negro, y nunca bajo un dato que haya que leer.
- **La Resistencia se fuma.** Un cigarrillo en escorzo, con el filtro al fondo y la brasa hacia quien mira, que se consume con cada golpe: el papel es lo que queda, la línea de puntos y la ceniza caída lo que había. Volumen a tinta, con trama y negro en la cara de abajo. Lo dibuja `module/cigarro.mjs`. Con una cuarta parte o menos, la brasa pasa a rojo; a cero, se apaga y deja de humear. El número sigue al lado.
- **Texturas** en una sola imagen, nunca en mosaico. Todo el arte pesa menos de 200 KB sin contar iconos.
- **Sin arte del cómic ni del manual, y nada generado por IA.** Las tres obras de las cabeceras son CC0 de museo y están acreditadas en `assets/CREDITOS.md`. Los retratos por defecto son iconos de game-icons.net en negativo, y el director puede recortar los del manual de su propio PDF.

Texto mínimo de 13 px. Los estados no dependen solo del color: los dados anulados van tachados, los fallos en aspa y los repetidos, subrayados.
