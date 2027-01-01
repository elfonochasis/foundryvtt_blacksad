/**
 * La Resistencia, dibujada: un cigarrillo en escorzo, con el filtro al fondo y la brasa hacia quien mira.
 * Es un cilindro proyectado: el radio crece hacia el frente y cada anillo es media elipse, así que la perspectiva aguanta con cualquier largo.
 */
const A = [13, 73], B = [203, 47], RA = 6.6, RB = 12.4, ESCORZO = 0.42;
const FILTRO = 0.25, MINIMO = 0.33;
const largo = Math.hypot(B[0] - A[0], B[1] - A[1]);
const eje = [(B[0] - A[0]) / largo, (B[1] - A[1]) / largo], normal = [-eje[1], eje[0]];
const radio = t => RA + (RB - RA) * t;
const n = x => Math.round(x * 10) / 10;

/** Punto de la superficie: t recorre el eje (0 filtro, 1 frente) y s la cruza (−1 arriba, 1 abajo). */
function punto(t, s, cara = -1) {
  const r = radio(t), e = cara * ESCORZO * r * Math.sqrt(Math.max(0, 1 - s * s));
  return [0, 1].map(i => A[i] + (B[i] - A[i]) * t + eje[i] * e + normal[i] * s * r);
}
const linea = ps => ps.map(p => p.map(n).join(" ")).join("L");
const anillo = (t, s0 = -1, s1 = 1, pasos = 10, diente = () => 0) => Array.from({ length: pasos + 1 }, (_, i) => { const s = s0 + (s1 - s0) * i / pasos; return punto(t + diente(i), s); });
const tramo = (t0, t1, s0 = -1, s1 = 1, diente) => `M${linea([...anillo(t0, s0, s1), ...anillo(t1, s0, s1, 10, diente).reverse()])}Z`;
const cara = (t, k = 1) => `M${linea(Array.from({ length: 24 }, (_, i) => { const a = i / 12 * Math.PI, r = radio(t) * k; return [0, 1].map(j => A[j] + (B[j] - A[j]) * t + eje[j] * ESCORZO * r * Math.cos(a) + normal[j] * r * Math.sin(a)); }))}Z`;

/** Cinta de humo: gruesa a media altura y afilada en las puntas. */
function humo([x, y], alto, ancho, giro, deriva) {
  const izq = [], der = [];
  for (let i = 0; i <= 18; i++) {
    const u = i / 18, cx = x + deriva * u + Math.sin(u * 7 + giro) * 5.5 * u, w = ancho * Math.sin(Math.PI * u) ** 0.8;
    izq.push([cx - w, y - alto * u]); der.push([cx + w, y - alto * u]);
  }
  return `M${linea([...izq, ...der.reverse()])}Z`;
}

export function cigarro(pct) {
  const v = Math.min(100, Math.max(0, Number(pct) || 0));
  const fin = MINIMO + (1 - MINIMO) * v / 100, brasa = fin - 0.05, quemado = brasa - 0.018;
  const diente = i => [0, .008, -.004, .01, .002, -.006, .009, 0, .007, -.005, 0][i];
  const d = (clase, trazo) => `<path class="${clase}" d="${trazo}"/>`;
  const aros = [];
  for (let t = FILTRO + 0.03; t < quemado - 0.01; t += 0.021) aros.push(`M${linea(anillo(t, 0.34 + 0.16 * Math.abs(Math.sin(t * 40)), 0.97, 4))}`);
  const corcho = [];
  for (let i = 0; i < 15; i++) { const p = punto(0.02 + (i * 0.37 % 1) * (FILTRO - 0.055), -0.72 + (i * 0.61 % 1) * 1.2); corcho.push(`<circle cx="${n(p[0])}" cy="${n(p[1])}" r="${n(0.55 + i % 3 * 0.22)}"/>`); }
  const frente = [0, 1].map(j => A[j] + (B[j] - A[j]) * fin);
  const suelo = (t, s) => { const p = punto(t, s); return [p[0] + 5, p[1] + radio(t) * 0.95]; };
  const sombra = `M${linea([suelo(0, 0), suelo(fin, 0.1), [suelo(fin, 0)[0] + 9, suelo(fin, 0.5)[1]], suelo(fin, 1), suelo(0, 1)])}Z`;
  // Lo consumido: el hueco hasta donde llegaba, y la ceniza que ha caído.
  const resto = v < 94 ? d("hueco", `M${linea([suelo(fin + 0.1, 0.75), suelo(1, 0.75)])}`) + [0.07, 0.115, 0.17].filter(x => fin + x < 1).map((x, i) => { const p = suelo(fin + x, 0.5 + i % 2 * 0.4); return `<ellipse class="mota" cx="${n(p[0])}" cy="${n(p[1])}" rx="${2.4 - i * 0.6}" ry="${1.5 - i * 0.35}"/>`; }).join("") : "";
  const alto = frente[1] - radio(fin) * 0.5 - 2;
  const vivo = v > 0;
  return `<svg class="bs-cigarro${vivo ? "" : " apagado"}${v <= 25 ? " bajo" : ""}" viewBox="0 0 224 98" aria-hidden="true" focusable="false">`
    + d("sombra", sombra) + resto
    + (vivo ? d("humo", humo([frente[0] + 1, frente[1] - radio(fin) * 0.5], alto, 2.5, 0, 8)) + d("humo fino", humo([frente[0] + 3, frente[1] - radio(fin) * 0.3], alto * 0.72, 1.3, 2.6, 13)) : "")
    + d("papel", tramo(FILTRO, quemado, -1, 1, diente)) + d("trama", aros.join("")) + d("negro", tramo(FILTRO, quemado, 0.8, 1))
    + d("corcho", tramo(0, FILTRO)) + `<g class="motas">${corcho.join("")}</g>` + d("negro", tramo(0, FILTRO, 0.66, 1)) + d("faja", tramo(FILTRO - 0.028, FILTRO - 0.012))
    + d("ceniza", tramo(quemado, fin)) + d("negro", tramo(quemado - 0.004, brasa - 0.012, -1, 1, diente)) + d("grieta", `M${linea(anillo(brasa + 0.016, -0.7, 0.2, 5, diente))}M${linea(anillo(brasa + 0.032, -0.1, 0.8, 5, diente))}`)
    + d("contorno", tramo(0, fin))
    + d("boca", cara(fin)) + d("ascua", cara(fin, 0.64)) + d("nucleo", cara(fin, 0.28))
    + "</svg>";
}
