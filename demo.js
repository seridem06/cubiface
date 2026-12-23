/* Rostro de ejemplo: una cabeza inventada, modelada y sombreada por código.
   Así la web muestra un mosaico desde el inicio sin usar la foto de nadie. */
function crearRostroDemo(W = 160, H = 256) {
  const { sqrt, abs, min, max, hypot } = Math;
  const elip = (x, y, z, cx, cy, cz, a, b, c) => {
    const px = x - cx, py = y - cy, pz = z - cz;
    const k0 = hypot(px / a, py / b, pz / c), k1 = hypot(px / (a * a), py / (b * b), pz / (c * c));
    return k1 < 1e-6 ? -min(a, b, c) : k0 * (k0 - 1) / k1;
  };
  const caps = (x, y, z, ax, ay, az, bx, by, bz, r1, r2) => {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const t = max(0, min(1, ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz)));
    return hypot(x - ax - dx * t, y - ay - dy * t, z - az - dz * t) - (r1 + (r2 - r1) * t);
  };
  const une = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k / 4; };
  const quita = (a, b, k) => -une(-a, b, k);

  // Devuelve [distancia, material] · 0 piel, 1 pelo, 2 ojo, 3 ropa, 4 labio
  function escena(x, y, z) {
    const s = abs(x);
    let p = elip(x, y, z, 0, .2, 0, .76, .92, .88);
    p = une(p, elip(x, y, z, 0, -.42, .18, .55, .62, .62), .3);
    p = une(p, elip(x, y, z, 0, -.9, .56, .2, .14, .2), .22);
    p = une(p, elip(s, y, z, .42, -.1, .56, .2, .17, .2), .2);
    p = une(p, caps(s, y, z, .12, .3, .82, .46, .3, .64, .07, .06), .14);
    p = quita(p, elip(s, y, z, .3, .12, .98, .19, .12, .22), .14);
    p = une(p, caps(x, y, z, 0, .26, .84, 0, -.13, 1.06, .055, .1), .1);
    p = une(p, elip(s, y, z, .1, -.16, .95, .075, .065, .1), .06);
    p = une(p, elip(s, y, z, .78, .04, -.05, .09, .22, .14), .06);
    p = une(p, caps(x, y, z, 0, -.7, -.12, 0, -1.8, -.25, .4, .46), .16);
    let d = p, m = 0;
    const labio = min(elip(x, y, z, 0, -.44, .83, .2, .04, .075), elip(x, y, z, 0, -.52, .81, .16, .05, .08));
    if (labio < d) { d = labio; m = 4; }
    const ojo = hypot(s - .3, y - .115, z - .64) - .165;
    if (ojo < d) { d = ojo; m = 2; }
    let pelo = elip(x, y, z, 0, .42, -.12, .86, .9, .92);
    pelo = quita(pelo, elip(x, y, z, .06, -.02, .95, .74, .72, .7), .1);
    pelo = quita(pelo, elip(s, y, z, .8, -.3, .3, .4, .5, .4), .1);
    if (pelo < d) { d = pelo; m = 1; }
    const ropa = une(elip(x, y, z, 0, -2.15, -.25, 1.55, .62, .6), caps(x, y, z, 0, -1.45, -.2, 0, -1.6, -.2, .52, .6), .2);
    if (ropa < d) { d = ropa; m = 3; }
    return [d, m];
  }

  const giro = .3, cg = Math.cos(giro), sg = Math.sin(giro);
  const en = (x, y, z) => escena(x * cg + z * sg, y, -x * sg + z * cg);
  const luz = [-.62, .5, .6], c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d"), im = g.createImageData(W, H), esc = 2.15 / W;

  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = (i - W / 2) * esc, y = (H / 2 - j) * esc - .24;
    let z = 1.6, d = 1, m = -1;
    for (let k = 0; k < 60 && z > -1.4; k++) {
      [d, m] = en(x, y, z);
      if (d < .003) break;
      z -= d * .8;
    }
    let v = .035;
    if (d < .01) {
      const e = .006;
      let nx = en(x + e, y, z)[0] - en(x - e, y, z)[0];
      let ny = en(x, y + e, z)[0] - en(x, y - e, z)[0];
      let nz = en(x, y, z + e)[0] - en(x, y, z - e)[0];
      const n = hypot(nx, ny, nz) || 1; nx /= n; ny /= n; nz /= n;
      let alb = [.86, .1, .8, .13, .42][m];
      const lx = x * cg + z * sg, lz = -x * sg + z * cg, sx = abs(lx);
      if (m === 0 && lz > .4) {                       // cejas
        const arco = .335 + .05 * Math.sin((sx - .1) * 7);
        if (sx > .1 && sx < .5 && abs(y - arco) < .035) alb = .12;
      }
      if (m === 2) {                                  // iris y párpado
        if (hypot(sx - .3, y - .105) < .062) alb = .05;
        if (y > .165) alb = .15;
      }
      if (m === 1) alb *= 1.3 + .3 * Math.sin((lx * 1.6 + y) * 34);
      // sombra suave hacia la luz
      let som = 1;
      for (let t = .05; t < 1.3;) {
        const h = en(x + luz[0] * t, y + luz[1] * t, z + luz[2] * t)[0];
        som = min(som, 9 * h / t);
        if (som < .02) { som = 0; break; }
        t += max(.03, h);
      }
      const dif = max(0, nx * luz[0] + ny * luz[1] + nz * luz[2]);
      const borde = max(0, nx * .85 - nz * .15) ** 2;
      const occ = max(0, min(1, en(x + nx * .12, y + ny * .12, z + nz * .12)[0] / .12));
      v = alb * (dif * max(0, som) * 1.05 + (.1 + .12 * max(0, nz)) * occ + borde * .3);
      if (m === 1) v += .25 * max(0, som) * dif ** 6;
    }
    const q = 255 * min(1, v) ** (1 / 2.2), o = (j * W + i) * 4;
    im.data[o] = im.data[o + 1] = im.data[o + 2] = q; im.data[o + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  return c;
}
