// Desenho isométrico. Cada face usa coordenadas locais de 0 a 160.
export function ilustrar(canvas) {
  const ctx = canvas.getContext("2d");
  ctx.scale(2, 2);
  const tinta = "#111";
  const papel = "#f2f2f0";
  const laranja = "#ff7d00";

  function linha(x, y, largura, altura, cor = tinta, peso = 1) {
    ctx.strokeStyle = cor;
    ctx.lineWidth = peso;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + largura, y + altura);
    ctx.stroke();
  }

  for (let x = 15; x < 480; x += 14) {
    for (let y = 12; y < 350; y += 14) {
      const alpha = .33 - Math.hypot(x - 250, y - 180) / 730;
      ctx.fillStyle = "rgba(0,0,0," + Math.max(0, alpha) + ")";
      ctx.fillRect(x, y, 1.2, 1.2);
    }
  }
  ctx.translate(252, 177);
  ctx.setLineDash([4, 5]);
  for (const dir of [1, -1]) {
    for (const y of [-131, 9, 149]) {
      linha(-202, y - dir * 101, 404, dir * 202, "#aeaea8", .8);
    }
  }
  for (const x of [-130, 130, 0]) linha(x, -166, 0, 330, "#aeaea8", .8);
  ctx.setLineDash([]);
  for (const [x, y] of [[-186, -84], [178, -80], [-165, 91], [164, 67], [0, -151]]) {
    linha(x - 5, y, 10, 0);
    linha(x, y - 5, 0, 10);
  }
  for (let k = 0; k < 130; k += 4) {
    linha(k, 150 - k / 2, 56, -2, "#95958f", .9);
  }

  function face(matriz, fundo, desenhar) {
    ctx.save();
    ctx.transform(...matriz);
    ctx.fillStyle = fundo;
    ctx.fillRect(0, 0, 160, 160);
    desenhar();
    ctx.strokeStyle = tinta;
    ctx.lineWidth = 2.2;
    ctx.strokeRect(0, 0, 160, 160);
    ctx.restore();
  }
  face([.8125, .40625, -.8125, .40625, 0, -131], "#fcfcf9", () => {
    ctx.fillStyle = laranja;
    ctx.fillRect(0, 62, 160, 36);
    linha(0, 80, 160, 0, "#a54e00", 1);
    for (let x = 15; x < 47; x += 5) linha(x, 123, 0, 15, tinta, 2);
  });
  face([.8125, .40625, 0, .875, -130, -66], papel, () => {
    ctx.fillStyle = tinta;
    ctx.fillRect(15, 17, 65, 51);
    ctx.fillStyle = "#fff";
    ctx.fillRect(16, 18, 63, 49);
    let x = 22;
    for (const w of [2,1,1,4,2,2,1,3,1,1,2,4,1,2,1]) {
      ctx.fillStyle = tinta;
      ctx.fillRect(x, 24, w, 26);
      x += w + 1.6;
    }
    linha(22, 56, 35, 0, tinta, 2);
    linha(22, 61, 23, 0);
    for (const pos of [23, 40]) {
      linha(pos, 138, 0, -22, tinta, 3);
      linha(pos, 116, -6, 8, tinta, 3);
      linha(pos, 116, 6, 8, tinta, 3);
    }
    linha(14, 142, 35, 0, tinta, 3);
    for (let i = 0; i < 5; i++) linha(110 + i * 8, 127, 0, 19, tinta, 4);
  });
  face([.8125, -.40625, 0, .875, 0, -1], "#dadad6", () => {
    for (let i = 2; i < 160; i += 3) linha(i, 0, 0, 160, "#595956", .8);
    ctx.fillStyle = laranja;
    ctx.fillRect(62, 0, 36, 58);
    ctx.fillStyle = tinta;
    ctx.fillRect(90, 114, 54, 31);
    for (let i = 0; i < 3; i++) linha(95, 121 + 6 * i, 40 - 7 * i, 0, papel, 2);
  });
}
