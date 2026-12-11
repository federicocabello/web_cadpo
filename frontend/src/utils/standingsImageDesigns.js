// Diseños para las imágenes PNG (1920x1080) de la tabla del campeonato.
// Todos reciben los mismos datos; solo cambia cómo se dibujan. Cada categoría elige
// su diseño en Administración → Categorías.

export const fitCanvasText = (context, value, maxWidth) => {
  const text = String(value || '');
  if (context.measureText(text).width <= maxWidth) return text;
  let fitted = text;
  while (fitted.length && context.measureText(`${fitted}…`).width > maxWidth) fitted = fitted.slice(0, -1);
  return fitted ? `${fitted}…` : '';
};

export const drawContainedCanvasImage = (context, image, x, y, width, height) => {
  if (!image?.width || !image?.height) return;
  const scale = Math.min(width / image.width, height / image.height);
  const drawWidth = image.width * scale;
  const drawHeight = image.height * scale;
  context.drawImage(image, x + (width - drawWidth) / 2, y + (height - drawHeight) / 2, drawWidth, drawHeight);
};

export const formatStandingPoints = value => Number(value || 0).toLocaleString('es-AR', { maximumFractionDigits: 2 });

const achievementText = achievements => [
  achievements.poles ? `${achievements.poles} POLE${achievements.poles === 1 ? '' : 'S'}` : '',
  achievements.sprints ? `${achievements.sprints} SPRINT` : '',
  achievements.finals ? `${achievements.finals} FINAL${achievements.finals === 1 ? '' : 'ES'}` : '',
].filter(Boolean).join(' • ');

const roundsLabel = count => `${count} FECHA${count === 1 ? '' : 'S'} CUMPLIDA${count === 1 ? '' : 'S'}`;

const resetContext = context => {
  context.clearRect(0, 0, 1920, 1080);
  context.globalAlpha = 1;
  context.textAlign = 'left';
  context.textBaseline = 'alphabetic';
  context.font = '400 16px Arial, sans-serif';
};

// data: { championship, standings (de la página), carLogos (de la página), categoryLogo, cadpoLogo,
//         completedRounds, nextRound, nextRoundLocation, leaderTotal, achievementsFor(standing) }

// ── Clásico: el diseño original (negro y rojo) ────────────────────────────────
const drawClassic = (context, data) => {
  const { championship, standings, carLogos, categoryLogo, cadpoLogo, completedRounds, nextRound, nextRoundLocation, leaderTotal } = data;
  resetContext(context);

  const background = context.createLinearGradient(0, 0, 1920, 1080);
  background.addColorStop(0, '#05070a');
  background.addColorStop(0.55, '#11151b');
  background.addColorStop(1, '#07090d');
  context.fillStyle = background;
  context.fillRect(0, 0, 1920, 1080);

  const redGlow = context.createRadialGradient(1550, 100, 20, 1550, 100, 850);
  redGlow.addColorStop(0, 'rgba(220, 38, 38, 0.27)');
  redGlow.addColorStop(1, 'rgba(220, 38, 38, 0)');
  context.fillStyle = redGlow;
  context.fillRect(0, 0, 1920, 1080);
  context.fillStyle = '#dc2626';
  context.fillRect(0, 0, 18, 1080);
  context.fillStyle = 'rgba(220, 38, 38, 0.15)';
  context.beginPath();
  context.moveTo(1420, 0);
  context.lineTo(1920, 0);
  context.lineTo(1920, 210);
  context.closePath();
  context.fill();

  drawContainedCanvasImage(context, categoryLogo, 70, 45, 150, 150);
  context.fillStyle = '#ef4444';
  context.font = '700 26px Arial, sans-serif';
  context.fillText('TABLA DEL CAMPEONATO', 250, 82);
  context.fillStyle = '#ffffff';
  context.font = '900 66px Arial Black, Arial, sans-serif';
  context.fillText(fitCanvasText(context, String(championship.categoria || '').toLocaleUpperCase('es-AR'), 1120), 250, 151);
  context.fillStyle = '#9ca3af';
  context.font = '700 26px Arial, sans-serif';
  context.fillText(`TEMPORADA ${championship.temporada} · ${championship.anio}`, 252, 191);

  context.textAlign = 'right';
  context.fillStyle = '#ffffff';
  context.font = '900 42px Arial Black, Arial, sans-serif';
  context.fillText(roundsLabel(completedRounds), 1815, 115);
  context.fillStyle = '#ffffff';
  context.font = '700 20px Arial, sans-serif';
  const nextRoundLabel = nextRound ? `PRÓXIMA FECHA: ${nextRound.circuito}` : 'CAMPEONATO FINALIZADO';
  context.fillText(fitCanvasText(context, nextRoundLabel, 670), 1815, 151);
  if (nextRound) {
    context.fillStyle = '#9ca3af';
    context.font = '600 17px Arial, sans-serif';
    context.fillText(fitCanvasText(context, nextRoundLocation, 670), 1815, 179);
  }
  drawContainedCanvasImage(context, cadpoLogo, 1670, 25, 145, 65);
  context.textAlign = 'left';

  const tableX = 70;
  const tableWidth = 1780;
  const headerY = 230;
  const headerHeight = 54;
  context.fillStyle = '#dc2626';
  context.beginPath();
  context.roundRect(tableX, headerY, tableWidth, headerHeight, 8);
  context.fill();
  context.fillStyle = '#ffffff';
  context.font = '800 21px Arial, sans-serif';
  context.fillText('POS.', 100, 265);
  context.fillText('PILOTO', 310, 265);
  context.textAlign = 'right';
  context.fillText('PUNTOS', 1260, 265);
  context.fillText('DIFERENCIA', 1480, 265);
  context.font = '800 17px Arial, sans-serif';
  context.fillText('TRAYECTORIA', 1810, 265);
  context.textAlign = 'left';

  const rowStart = 296;
  const rowHeight = 70;
  standings.forEach((standing, index) => {
    const y = rowStart + index * rowHeight;
    context.fillStyle = standing.excluido ? '#000000' : index % 2 ? 'rgba(255,255,255,0.035)' : 'rgba(255,255,255,0.075)';
    context.beginPath();
    context.roundRect(tableX, y, tableWidth, rowHeight - 7, 7);
    context.fill();
    if (!standing.excluido && standing.position <= 3) {
      context.fillStyle = standing.position === 1 ? '#facc15' : standing.position === 2 ? '#d1d5db' : '#c56a30';
      context.fillRect(tableX, y, 8, rowHeight - 7);
    }

    context.fillStyle = standing.excluido ? '#4b5563' : standing.position === 1 ? '#facc15' : standing.position === 2 ? '#e5e7eb' : standing.position === 3 ? '#fb923c' : '#9ca3af';
    context.font = '900 38px Arial Black, Arial, sans-serif';
    context.fillText(standing.excluido ? '—' : `${standing.position}°`, 105, y + 45);
    drawContainedCanvasImage(context, carLogos[index], 190, y + 8, 90, 47);

    context.fillStyle = standing.excluido ? '#9ca3af' : '#ffffff';
    context.font = '800 27px Arial, sans-serif';
    context.fillText(fitCanvasText(context, standing.piloto, standing.campeon && !standing.excluido ? 560 : 700), 310, y + 30);
    if (standing.campeon && !standing.excluido) {
      context.fillStyle = '#facc15';
      context.font = '900 16px Arial, sans-serif';
      context.fillText('CAMPEÓN', 900, y + 29);
    }
    context.fillStyle = standing.excluido ? '#59616d' : '#7f8794';
    context.font = '600 17px Arial, sans-serif';
    context.fillText(fitCanvasText(context, [standing.marca, standing.modelo].filter(Boolean).join(' ') || 'Auto sin informar', 700), 310, y + 53);

    if (standing.excluido) {
      context.textAlign = 'center';
      context.fillStyle = '#a3aab5';
      context.font = '800 23px Arial, sans-serif';
      context.fillText('EXCLUIDO', 1535, y + 42);
      context.textAlign = 'left';
      return;
    }

    context.textAlign = 'right';
    context.fillStyle = '#22d3ee';
    context.font = '900 34px Arial Black, Arial, sans-serif';
    context.fillText(formatStandingPoints(standing.total), 1260, y + 44);
    const difference = Math.max(0, Math.round((leaderTotal - Number(standing.total || 0)) * 100) / 100);
    context.fillStyle = '#d1d5db';
    context.font = '800 21px Arial, sans-serif';
    context.fillText(standing.position === 1 ? '' : formatStandingPoints(difference), 1480, y + 43);
    context.fillStyle = '#ffffff';
    context.font = '700 14px Arial, sans-serif';
    context.fillText(achievementText(data.achievementsFor(standing)), 1810, y + 42);
    context.textAlign = 'left';
  });

  context.fillStyle = '#59616d';
  context.font = '600 18px Arial, sans-serif';
  context.fillText('CADPO TORNEOS · Comunidad Argentina de Pilotos Online', 72, 1040);
  context.textAlign = 'right';
  context.fillText('www.cadpotorneos.com', 1848, 1040);
};

// ── Ruta (pensado para TC): azul noche, celeste y blanco, filas en diagonal ──
const slantedRect = (context, x, y, width, height, slant) => {
  context.beginPath();
  context.moveTo(x + slant, y);
  context.lineTo(x + width, y);
  context.lineTo(x + width - slant, y + height);
  context.lineTo(x, y + height);
  context.closePath();
};

const drawRoad = (context, data) => {
  const { championship, standings, carLogos, categoryLogo, cadpoLogo, completedRounds, nextRound, nextRoundLocation, leaderTotal } = data;
  resetContext(context);
  const celeste = '#38bdf8';
  const gold = '#fbbf24';

  // Fondo: azul noche con un haz celeste y franjas diagonales finas.
  const background = context.createLinearGradient(0, 0, 1920, 1080);
  background.addColorStop(0, '#030712');
  background.addColorStop(0.45, '#0b1730');
  background.addColorStop(1, '#020617');
  context.fillStyle = background;
  context.fillRect(0, 0, 1920, 1080);
  const glow = context.createRadialGradient(260, 120, 10, 260, 120, 900);
  glow.addColorStop(0, 'rgba(56, 189, 248, 0.22)');
  glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
  context.fillStyle = glow;
  context.fillRect(0, 0, 1920, 1080);
  context.save();
  context.strokeStyle = 'rgba(148, 197, 255, 0.05)';
  context.lineWidth = 2;
  for (let x = -1080; x < 1920; x += 38) {
    context.beginPath();
    context.moveTo(x, 1080);
    context.lineTo(x + 1080, 0);
    context.stroke();
  }
  context.restore();

  // Franja superior blanca y celeste.
  context.fillStyle = celeste;
  context.fillRect(0, 0, 1920, 10);
  context.fillStyle = '#ffffff';
  context.fillRect(0, 10, 1920, 4);

  // Encabezado: bloque diagonal celeste con el logo de la categoría.
  context.fillStyle = 'rgba(56, 189, 248, 0.12)';
  slantedRect(context, 40, 40, 1150, 170, 60);
  context.fill();
  context.fillStyle = celeste;
  slantedRect(context, 40, 40, 210, 170, 60);
  context.fill();
  drawContainedCanvasImage(context, categoryLogo, 80, 55, 140, 140);

  context.fillStyle = celeste;
  context.font = '800 24px Arial, sans-serif';
  context.fillText('CAMPEONATO · POSICIONES', 290, 86);
  context.fillStyle = '#ffffff';
  // El nombre se achica hasta 44px para entrar entero antes de recortarlo.
  const categoryTitle = String(championship.categoria || '').toLocaleUpperCase('es-AR');
  let titleSize = 70;
  do {
    context.font = `italic 900 ${titleSize}px Arial Black, Arial, sans-serif`;
    titleSize -= 2;
  } while (titleSize >= 44 && context.measureText(categoryTitle).width > 860);
  context.fillText(fitCanvasText(context, categoryTitle, 860), 285, 158);
  context.fillStyle = '#cbd5e1';
  context.font = '700 25px Arial, sans-serif';
  context.fillText(`TEMPORADA ${championship.temporada} · ${championship.anio}`, 290, 195);

  // Bloque derecho: fechas cumplidas y próxima fecha.
  context.textAlign = 'right';
  drawContainedCanvasImage(context, cadpoLogo, 1700, 34, 150, 62);
  context.fillStyle = gold;
  context.font = 'italic 900 44px Arial Black, Arial, sans-serif';
  context.fillText(roundsLabel(completedRounds), 1850, 140);
  context.fillStyle = '#ffffff';
  context.font = '800 20px Arial, sans-serif';
  context.fillText(fitCanvasText(context, nextRound ? `PRÓXIMA: ${nextRound.circuito}` : 'CAMPEONATO FINALIZADO', 640), 1850, 175);
  if (nextRound) {
    context.fillStyle = '#94a3b8';
    context.font = '600 17px Arial, sans-serif';
    context.fillText(fitCanvasText(context, nextRoundLocation, 640), 1850, 202);
  }
  context.textAlign = 'left';

  // Encabezado de la tabla.
  const headerY = 238;
  context.fillStyle = '#e2e8f0';
  context.font = '800 18px Arial, sans-serif';
  context.fillText('POS', 92, headerY + 20);
  context.fillText('PILOTO', 330, headerY + 20);
  context.textAlign = 'right';
  context.fillText('PUNTOS', 1290, headerY + 20);
  context.fillText('DIF.', 1480, headerY + 20);
  context.fillText('TRAYECTORIA', 1840, headerY + 20);
  context.textAlign = 'left';
  context.fillStyle = celeste;
  context.fillRect(70, headerY + 32, 1780, 3);

  const rowStart = 290;
  const rowHeight = 70;
  standings.forEach((standing, index) => {
    const y = rowStart + index * rowHeight;
    const height = rowHeight - 9;
    const podium = !standing.excluido && standing.position <= 3;
    const podiumColor = standing.position === 1 ? gold : standing.position === 2 ? '#e2e8f0' : '#f59e0b';

    // Fila en diagonal.
    context.fillStyle = standing.excluido ? 'rgba(0,0,0,0.6)' : index % 2 ? 'rgba(15, 30, 60, 0.75)' : 'rgba(30, 58, 105, 0.55)';
    slantedRect(context, 70, y, 1780, height, 22);
    context.fill();

    // Casilla de posición.
    context.fillStyle = standing.excluido ? '#1f2937' : podium ? podiumColor : celeste;
    slantedRect(context, 70, y, 130, height, 22);
    context.fill();
    context.textAlign = 'center';
    context.fillStyle = standing.excluido ? '#6b7280' : '#020617';
    context.font = 'italic 900 36px Arial Black, Arial, sans-serif';
    context.fillText(standing.excluido ? '—' : String(standing.position), 133, y + 44);
    context.textAlign = 'left';

    drawContainedCanvasImage(context, carLogos[index], 215, y + 8, 92, 45);

    context.fillStyle = standing.excluido ? '#94a3b8' : '#ffffff';
    context.font = 'italic 800 28px Arial, sans-serif';
    context.fillText(fitCanvasText(context, String(standing.piloto || '').toLocaleUpperCase('es-AR'), standing.campeon && !standing.excluido ? 520 : 680), 330, y + 31);
    if (standing.campeon && !standing.excluido) {
      context.fillStyle = gold;
      context.font = '900 16px Arial, sans-serif';
      context.fillText('★ CAMPEÓN', 870, y + 30);
    }
    context.fillStyle = standing.excluido ? '#475569' : '#7dd3fc';
    context.font = '600 16px Arial, sans-serif';
    context.fillText(fitCanvasText(context, [standing.marca, standing.modelo].filter(Boolean).join(' ').toLocaleUpperCase('es-AR') || 'AUTO SIN INFORMAR', 680), 331, y + 52);

    if (standing.excluido) {
      context.textAlign = 'center';
      context.fillStyle = '#94a3b8';
      context.font = '800 22px Arial, sans-serif';
      context.fillText('EXCLUIDO', 1560, y + 40);
      context.textAlign = 'left';
      return;
    }

    context.textAlign = 'right';
    context.fillStyle = '#ffffff';
    context.font = 'italic 900 36px Arial Black, Arial, sans-serif';
    context.fillText(formatStandingPoints(standing.total), 1290, y + 44);
    const difference = Math.max(0, Math.round((leaderTotal - Number(standing.total || 0)) * 100) / 100);
    context.fillStyle = '#94a3b8';
    context.font = '800 21px Arial, sans-serif';
    context.fillText(standing.position === 1 ? '' : formatStandingPoints(difference), 1480, y + 42);
    context.fillStyle = '#e2e8f0';
    context.font = '700 14px Arial, sans-serif';
    context.fillText(achievementText(data.achievementsFor(standing)), 1820, y + 41);
    context.textAlign = 'left';
  });

  // Pie con bandera a cuadros.
  const flagY = 1012;
  for (let col = 0; col < 24; col += 1) {
    for (let row = 0; row < 2; row += 1) {
      context.fillStyle = (col + row) % 2 ? 'rgba(255,255,255,0.75)' : 'rgba(2,6,23,0.9)';
      context.fillRect(70 + col * 14, flagY + row * 14, 14, 14);
    }
  }
  context.fillStyle = '#64748b';
  context.font = '600 18px Arial, sans-serif';
  context.fillText('CADPO TORNEOS · Comunidad Argentina de Pilotos Online', 420, 1036);
  context.textAlign = 'right';
  context.fillStyle = celeste;
  context.fillText('www.cadpotorneos.com', 1850, 1036);
  context.textAlign = 'left';
};

// ── Utilidades de los diseños nuevos ─────────────────────────────────────────
const NEW_DESIGN_FONTS = ['40px Anton', 'italic 800 32px "Barlow Condensed"', '700 24px "Barlow Condensed"', '600 20px "Barlow Condensed"', '700 32px Rajdhani', '600 20px Rajdhani'];
const ANTON = 'Anton, "Arial Black", Arial, sans-serif';
const BARLOW = '"Barlow Condensed", "Arial Narrow", Arial, sans-serif';
const RAJ = 'Rajdhani, Arial, sans-serif';
const podiumTone = position => (position === 1 ? '#f5c542' : position === 2 ? '#d9dee5' : '#d58a4a');
const standingDifference = (leaderTotal, standing) => Math.max(0, Math.round((leaderTotal - Number(standing.total || 0)) * 100) / 100);
const carText = standing => [standing.marca, standing.modelo].filter(Boolean).join(' ').toLocaleUpperCase('es-AR') || 'AUTO SIN INFORMAR';
const upper = value => String(value || '').toLocaleUpperCase('es-AR');
// Achica la letra hasta que el texto entre en el ancho (sin bajar de min).
const fitFont = (context, text, maxWidth, size, min, build) => {
  let current = size;
  do { context.font = build(current); current -= 2; } while (current >= min && context.measureText(text).width > maxWidth);
  return fitCanvasText(context, text, maxWidth);
};

// ── Paddock: fondo claro, encabezado negro y rojo, filas blancas ─────────────
const drawPaddock = (context, data) => {
  const { championship, standings, carLogos, categoryLogo, cadpoLogo, completedRounds, nextRound, nextRoundLocation, leaderTotal } = data;
  resetContext(context);
  const red = '#dc2626';
  context.fillStyle = '#eceef2';
  context.fillRect(0, 0, 1920, 1080);
  context.save();
  context.strokeStyle = 'rgba(15, 23, 42, 0.035)';
  context.lineWidth = 2;
  for (let x = -1080; x < 1920; x += 30) { context.beginPath(); context.moveTo(x, 1080); context.lineTo(x + 1080, 0); context.stroke(); }
  context.restore();

  // Encabezado negro con bloque rojo en diagonal a la derecha.
  context.fillStyle = '#0b0b0e';
  context.fillRect(0, 0, 1920, 214);
  context.fillStyle = red;
  slantedRect(context, 1290, 0, 700, 214, 70);
  context.fill();
  context.fillStyle = '#0b0b0e';
  slantedRect(context, 1262, 0, 26, 214, 70);
  context.fill();
  context.fillStyle = red;
  context.fillRect(0, 214, 1920, 6);

  drawContainedCanvasImage(context, categoryLogo, 60, 32, 150, 150);
  context.fillStyle = '#f87171';
  context.font = `700 26px ${BARLOW}`;
  context.fillText('TABLA DEL CAMPEONATO', 240, 70);
  context.fillStyle = '#ffffff';
  context.fillText(fitFont(context, upper(championship.categoria), 960, 84, 50, size => `${size}px ${ANTON}`), 238, 158);
  context.fillStyle = '#9ca3af';
  context.font = `600 26px ${BARLOW}`;
  context.fillText(`TEMPORADA ${championship.temporada} · ${championship.anio}`, 240, 194);

  context.textAlign = 'right';
  drawContainedCanvasImage(context, cadpoLogo, 1700, 22, 150, 60);
  context.fillStyle = '#ffffff';
  context.font = `46px ${ANTON}`;
  context.fillText(roundsLabel(completedRounds), 1850, 140);
  context.font = `700 23px ${BARLOW}`;
  context.fillText(fitCanvasText(context, nextRound ? `PRÓXIMA FECHA: ${upper(nextRound.circuito)}` : 'CAMPEONATO FINALIZADO', 560), 1850, 172);
  if (nextRound) {
    context.fillStyle = 'rgba(255,255,255,0.8)';
    context.font = `600 19px ${BARLOW}`;
    context.fillText(fitCanvasText(context, nextRoundLocation, 560), 1850, 198);
  }

  context.textAlign = 'left';
  context.fillStyle = '#4b5563';
  context.font = `700 20px ${BARLOW}`;
  context.fillText('POS', 92, 262);
  context.fillText('PILOTO', 318, 262);
  context.textAlign = 'right';
  context.fillText('PUNTOS', 1300, 262);
  context.fillText('DIF.', 1480, 262);
  context.fillText('TRAYECTORIA', 1840, 262);
  context.textAlign = 'left';

  const rowStart = 278;
  const rowHeight = 73;
  standings.forEach((standing, index) => {
    const y = rowStart + index * rowHeight;
    const height = rowHeight - 9;
    const podium = !standing.excluido && standing.position <= 3;
    context.save();
    context.shadowColor = 'rgba(15, 23, 42, 0.12)';
    context.shadowBlur = 14;
    context.shadowOffsetY = 3;
    context.fillStyle = standing.excluido ? '#d1d5db' : '#ffffff';
    context.beginPath();
    context.roundRect(70, y, 1780, height, 6);
    context.fill();
    context.restore();

    context.fillStyle = standing.excluido ? '#9ca3af' : podium ? podiumTone(standing.position) : '#0b0b0e';
    slantedRect(context, 70, y, 128, height, 18);
    context.fill();
    context.textAlign = 'center';
    context.fillStyle = podium ? '#111111' : '#ffffff';
    context.font = `40px ${ANTON}`;
    context.fillText(standing.excluido ? '—' : String(standing.position), 132, y + 47);
    context.textAlign = 'left';
    drawContainedCanvasImage(context, carLogos[index], 210, y + 8, 92, 48);

    context.fillStyle = standing.excluido ? '#6b7280' : '#111111';
    context.font = `italic 800 33px ${BARLOW}`;
    context.fillText(fitCanvasText(context, upper(standing.piloto), standing.campeon && !standing.excluido ? 560 : 720), 318, y + 33);
    if (standing.campeon && !standing.excluido) {
      context.fillStyle = red;
      context.font = `800 19px ${BARLOW}`;
      context.fillText('★ CAMPEÓN', 900, y + 31);
    }
    context.fillStyle = '#6b7280';
    context.font = `600 18px ${BARLOW}`;
    context.fillText(fitCanvasText(context, carText(standing), 720), 319, y + 55);

    if (standing.excluido) {
      context.textAlign = 'center';
      context.fillStyle = '#4b5563';
      context.font = `800 24px ${BARLOW}`;
      context.fillText('EXCLUIDO', 1560, y + 42);
      context.textAlign = 'left';
      return;
    }
    context.textAlign = 'right';
    context.fillStyle = red;
    context.font = `40px ${ANTON}`;
    context.fillText(formatStandingPoints(standing.total), 1300, y + 47);
    context.fillStyle = '#374151';
    context.font = `700 25px ${BARLOW}`;
    context.fillText(standing.position === 1 ? '' : formatStandingPoints(standingDifference(leaderTotal, standing)), 1480, y + 44);
    context.fillStyle = '#111111';
    context.font = `700 19px ${BARLOW}`;
    context.fillText(achievementText(data.achievementsFor(standing)), 1830, y + 42);
    context.textAlign = 'left';
  });

  context.fillStyle = '#6b7280';
  context.font = `600 20px ${BARLOW}`;
  context.fillText('CADPO TORNEOS · COMUNIDAD ARGENTINA DE PILOTOS ONLINE', 72, 1050);
  context.textAlign = 'right';
  context.fillStyle = red;
  context.fillText('WWW.CADPOTORNEOS.COM', 1848, 1050);
  context.textAlign = 'left';
};

// ── Carbono: fibra de carbono y dorado, con el podio en tarjetas ─────────────
const drawCarbon = (context, data) => {
  const { championship, standings, carLogos, categoryLogo, cadpoLogo, completedRounds, nextRound, nextRoundLocation, leaderTotal } = data;
  resetContext(context);
  const gold = '#f5c542';
  context.fillStyle = '#0a0a0c';
  context.fillRect(0, 0, 1920, 1080);
  // Trama de fibra de carbono.
  for (let y = 0; y < 1080; y += 12) {
    for (let x = 0; x < 1920; x += 12) {
      context.fillStyle = ((x + y) / 12) % 2 ? 'rgba(255,255,255,0.028)' : 'rgba(255,255,255,0.006)';
      context.fillRect(x, y, 12, 6);
      context.fillStyle = ((x + y) / 12) % 2 ? 'rgba(255,255,255,0.006)' : 'rgba(255,255,255,0.028)';
      context.fillRect(x, y + 6, 12, 6);
    }
  }
  const glow = context.createRadialGradient(960, 0, 10, 960, 0, 1000);
  glow.addColorStop(0, 'rgba(245, 197, 66, 0.16)');
  glow.addColorStop(1, 'rgba(245, 197, 66, 0)');
  context.fillStyle = glow;
  context.fillRect(0, 0, 1920, 1080);

  drawContainedCanvasImage(context, categoryLogo, 60, 34, 130, 130);
  context.fillStyle = '#ffffff';
  context.fillText(fitFont(context, upper(championship.categoria), 980, 72, 46, size => `${size}px ${ANTON}`), 214, 112);
  context.fillStyle = gold;
  context.font = `700 25px ${BARLOW}`;
  context.fillText(`TEMPORADA ${championship.temporada} · ${championship.anio} · ${roundsLabel(completedRounds)}`, 216, 152);
  context.textAlign = 'right';
  drawContainedCanvasImage(context, cadpoLogo, 1700, 30, 150, 60);
  context.fillStyle = '#ffffff';
  context.font = `700 24px ${BARLOW}`;
  context.fillText(fitCanvasText(context, nextRound ? `PRÓXIMA: ${upper(nextRound.circuito)}` : 'CAMPEONATO FINALIZADO', 620), 1850, 128);
  if (nextRound) {
    context.fillStyle = '#9ca3af';
    context.font = `600 19px ${BARLOW}`;
    context.fillText(fitCanvasText(context, nextRoundLocation, 620), 1850, 154);
  }
  context.textAlign = 'left';

  const podium = standings.filter(standing => !standing.excluido && standing.position <= 3).slice(0, 3);
  const others = standings.filter(standing => !podium.includes(standing));
  const logoFor = standing => carLogos[standings.indexOf(standing)];
  let listStart = 200;
  let rowHeight = 78;

  if (podium.length) {
    const cards = [[podium[1], 70, 226, 250], [podium[0], 670, 196, 280], [podium[2], 1270, 226, 250]];
    cards.forEach(([standing, x, y, height]) => {
      if (!standing) return;
      const tone = podiumTone(standing.position);
      const fill = context.createLinearGradient(x, y, x, y + height);
      fill.addColorStop(0, 'rgba(255,255,255,0.10)');
      fill.addColorStop(1, 'rgba(255,255,255,0.03)');
      context.fillStyle = fill;
      context.beginPath();
      context.roundRect(x, y, 580, height, 10);
      context.fill();
      context.strokeStyle = 'rgba(255,255,255,0.12)';
      context.lineWidth = 1.5;
      context.stroke();
      context.fillStyle = tone;
      context.fillRect(x, y, 580, 7);
      context.font = `96px ${ANTON}`;
      context.fillText(String(standing.position), x + 26, y + 112);
      drawContainedCanvasImage(context, logoFor(standing), x + 430, y + 26, 124, 66);
      context.fillStyle = '#ffffff';
      context.fillText(fitFont(context, upper(standing.piloto), 500, 40, 26, size => `italic 800 ${size}px ${BARLOW}`), x + 28, y + height - 82);
      if (standing.campeon) {
        context.fillStyle = gold;
        context.font = `800 18px ${BARLOW}`;
        context.fillText('★ CAMPEÓN', x + 110, y + 56);
      }
      context.fillStyle = '#9ca3af';
      context.font = `600 17px ${BARLOW}`;
      context.fillText(fitCanvasText(context, carText(standing), 500), x + 28, y + height - 56);
      context.fillStyle = tone;
      context.font = `48px ${ANTON}`;
      const points = formatStandingPoints(standing.total);
      context.fillText(points, x + 28, y + height - 12);
      const pointsWidth = context.measureText(points).width;
      context.fillStyle = '#d1d5db';
      context.font = `700 20px ${BARLOW}`;
      context.fillText(standing.position === 1 ? 'PTS' : `PTS  ·  DIF. ${formatStandingPoints(standingDifference(leaderTotal, standing))}`, x + 38 + pointsWidth, y + height - 16);
      context.textAlign = 'right';
      context.fillStyle = '#ffffff';
      context.font = `700 17px ${BARLOW}`;
      context.fillText(achievementText(data.achievementsFor(standing)), x + 556, y + 118);
      context.textAlign = 'left';
    });
    listStart = 500;
    rowHeight = 70;
  }

  others.forEach((standing, index) => {
    const y = listStart + index * rowHeight;
    const height = rowHeight - 10;
    context.fillStyle = standing.excluido ? 'rgba(0,0,0,0.65)' : 'rgba(255,255,255,0.055)';
    context.beginPath();
    context.roundRect(70, y, 1780, height, 6);
    context.fill();
    context.fillStyle = standing.excluido ? '#374151' : gold;
    context.fillRect(70, y, 5, height);
    context.textAlign = 'center';
    context.fillStyle = standing.excluido ? '#6b7280' : '#ffffff';
    context.font = `36px ${ANTON}`;
    context.fillText(standing.excluido ? '—' : String(standing.position), 135, y + height / 2 + 13);
    context.textAlign = 'left';
    drawContainedCanvasImage(context, logoFor(standing), 200, y + 7, 86, height - 14);
    context.fillStyle = standing.excluido ? '#9ca3af' : '#ffffff';
    context.font = `italic 800 30px ${BARLOW}`;
    context.fillText(fitCanvasText(context, upper(standing.piloto), 560), 310, y + height / 2 + 2);
    context.fillStyle = '#9ca3af';
    context.font = `600 16px ${BARLOW}`;
    context.fillText(fitCanvasText(context, carText(standing), 560), 311, y + height / 2 + 23);
    if (standing.excluido) {
      context.textAlign = 'center';
      context.font = `800 22px ${BARLOW}`;
      context.fillText('EXCLUIDO', 1300, y + height / 2 + 8);
      context.textAlign = 'left';
      return;
    }
    context.textAlign = 'right';
    context.fillStyle = '#ffffff';
    context.font = `36px ${ANTON}`;
    context.fillText(formatStandingPoints(standing.total), 1240, y + height / 2 + 13);
    context.fillStyle = '#9ca3af';
    context.font = `700 23px ${BARLOW}`;
    context.fillText(formatStandingPoints(standingDifference(leaderTotal, standing)), 1420, y + height / 2 + 9);
    context.fillStyle = '#e5e7eb';
    context.font = `700 18px ${BARLOW}`;
    context.fillText(achievementText(data.achievementsFor(standing)), 1830, y + height / 2 + 7);
    context.textAlign = 'left';
  });

  context.fillStyle = gold;
  context.fillRect(70, 1022, 120, 4);
  context.fillStyle = '#6b7280';
  context.font = `600 19px ${BARLOW}`;
  context.fillText('CADPO TORNEOS · COMUNIDAD ARGENTINA DE PILOTOS ONLINE', 210, 1032);
  context.textAlign = 'right';
  context.fillStyle = gold;
  context.fillText('WWW.CADPOTORNEOS.COM', 1850, 1032);
  context.textAlign = 'left';
};

// ── Cronometraje: torre de tiempos tipo transmisión, con barra de puntos ─────
const drawTiming = (context, data) => {
  const { championship, standings, carLogos, categoryLogo, cadpoLogo, completedRounds, nextRound, nextRoundLocation, leaderTotal } = data;
  resetContext(context);
  const red = '#e10600';
  const background = context.createLinearGradient(0, 0, 1920, 0);
  background.addColorStop(0, '#000000');
  background.addColorStop(1, '#16161c');
  context.fillStyle = background;
  context.fillRect(0, 0, 1920, 1080);
  // Logo de la categoría grande y apagado de fondo.
  if (categoryLogo?.width) {
    context.save();
    context.globalAlpha = 0.06;
    drawContainedCanvasImage(context, categoryLogo, 1180, 260, 760, 760);
    context.restore();
  }

  context.fillStyle = red;
  context.fillRect(70, 50, 10, 150);
  context.font = `italic 800 28px ${BARLOW}`;
  context.fillText('CLASIFICACIÓN DEL CAMPEONATO', 104, 84);
  context.fillStyle = '#ffffff';
  context.fillText(fitFont(context, upper(championship.categoria), 1000, 86, 50, size => `italic 800 ${size}px ${BARLOW}`), 100, 162);
  context.fillStyle = '#a1a1aa';
  context.font = `600 27px ${RAJ}`;
  context.fillText(`TEMPORADA ${championship.temporada} · ${championship.anio}`, 104, 198);

  context.textAlign = 'right';
  drawContainedCanvasImage(context, categoryLogo, 1560, 48, 130, 100);
  drawContainedCanvasImage(context, cadpoLogo, 1710, 60, 140, 70);
  context.fillStyle = '#ffffff';
  context.font = `700 26px ${RAJ}`;
  const roundsWidth = (() => { context.font = `700 26px ${RAJ}`; return context.measureText(roundsLabel(completedRounds)).width; })();
  context.fillStyle = red;
  context.fillRect(1850 - roundsWidth - 28, 160, roundsWidth + 28, 38);
  context.fillStyle = '#ffffff';
  context.fillText(roundsLabel(completedRounds), 1836, 188);
  context.fillStyle = '#d4d4d8';
  context.font = `600 20px ${RAJ}`;
  context.fillText(fitCanvasText(context, nextRound ? `PRÓXIMA: ${upper(nextRound.circuito)}${nextRoundLocation ? ` · ${upper(nextRoundLocation)}` : ''}` : 'CAMPEONATO FINALIZADO', 760), 1850, 226);
  context.textAlign = 'left';

  // Cabecera de columnas.
  context.fillStyle = '#26262e';
  context.fillRect(70, 246, 1780, 36);
  context.fillStyle = '#a1a1aa';
  context.font = `700 18px ${RAJ}`;
  context.fillText('POS', 94, 270);
  context.fillText('PILOTO', 300, 270);
  context.fillText('PUNTOS', 960, 270);
  context.textAlign = 'right';
  context.fillText('DIF.', 1560, 270);
  context.fillText('TRAYECTORIA', 1836, 270);
  context.textAlign = 'left';

  const rowStart = 286;
  const rowHeight = 72;
  standings.forEach((standing, index) => {
    const y = rowStart + index * rowHeight;
    const height = rowHeight - 4;
    context.fillStyle = standing.excluido ? '#050505' : index % 2 ? 'rgba(255,255,255,0.03)' : 'rgba(255,255,255,0.07)';
    context.fillRect(70, y, 1780, height);
    const podium = !standing.excluido && standing.position <= 3;
    context.fillStyle = standing.excluido ? '#27272a' : podium ? podiumTone(standing.position) : '#ffffff';
    context.fillRect(70, y, 96, height);
    context.textAlign = 'center';
    context.fillStyle = standing.excluido ? '#71717a' : '#000000';
    context.font = `700 42px ${RAJ}`;
    context.fillText(standing.excluido ? '—' : String(standing.position), 118, y + height / 2 + 15);
    context.textAlign = 'left';
    context.fillStyle = standing.excluido ? '#3f3f46' : red;
    context.fillRect(166, y, 7, height);
    drawContainedCanvasImage(context, carLogos[index], 186, y + 9, 92, height - 18);

    context.fillStyle = standing.excluido ? '#a1a1aa' : '#ffffff';
    context.font = `italic 700 32px ${BARLOW}`;
    context.fillText(fitCanvasText(context, upper(standing.piloto), standing.campeon && !standing.excluido ? 480 : 620), 300, y + 34);
    if (standing.campeon && !standing.excluido) {
      context.fillStyle = '#f5c542';
      context.font = `700 18px ${RAJ}`;
      context.fillText('★ CAMPEÓN', 800, y + 32);
    }
    context.fillStyle = '#8b8b95';
    context.font = `600 17px ${RAJ}`;
    context.fillText(fitCanvasText(context, carText(standing), 620), 301, y + 57);

    if (standing.excluido) {
      context.fillStyle = '#a1a1aa';
      context.font = `700 24px ${RAJ}`;
      context.fillText('EXCLUIDO', 960, y + 44);
      return;
    }
    // Barra de puntos proporcional al líder.
    const ratio = leaderTotal > 0 ? Math.max(0, Math.min(1, Number(standing.total || 0) / leaderTotal)) : 0;
    context.fillStyle = 'rgba(255,255,255,0.08)';
    context.fillRect(960, y + 27, 400, 14);
    const bar = context.createLinearGradient(960, 0, 1360, 0);
    bar.addColorStop(0, '#7f0400');
    bar.addColorStop(1, podium ? podiumTone(standing.position) : red);
    context.fillStyle = bar;
    context.fillRect(960, y + 27, 400 * ratio, 14);
    context.textAlign = 'right';
    context.fillStyle = '#ffffff';
    context.font = `700 38px ${RAJ}`;
    context.fillText(formatStandingPoints(standing.total), 1470, y + 48);
    context.fillStyle = standing.position === 1 ? '#f5c542' : '#a1a1aa';
    context.font = `700 24px ${RAJ}`;
    context.fillText(standing.position === 1 ? '' : formatStandingPoints(standingDifference(leaderTotal, standing)), 1560, y + 45);
    context.fillStyle = '#e4e4e7';
    context.font = `600 18px ${RAJ}`;
    context.fillText(achievementText(data.achievementsFor(standing)), 1836, y + 44);
    context.textAlign = 'left';
  });

  context.fillStyle = '#71717a';
  context.font = `600 19px ${RAJ}`;
  context.fillText('CADPO TORNEOS · COMUNIDAD ARGENTINA DE PILOTOS ONLINE', 72, 1050);
  context.textAlign = 'right';
  context.fillStyle = '#ffffff';
  context.fillText('WWW.CADPOTORNEOS.COM', 1848, 1050);
  context.textAlign = 'left';
};


export const standingsImageDesigns = [
  { id: 'clasico', nombre: 'Clásico CADPO', descripcion: 'Negro y rojo, el diseño original.', draw: drawClassic },
  { id: 'ruta', nombre: 'Ruta', descripcion: 'Azul noche, celeste y blanco con filas en diagonal. Pensado para TC.', draw: drawRoad },
  { id: 'paddock', nombre: 'Paddock', descripcion: 'Fondo claro con encabezado negro y rojo y filas blancas.', draw: drawPaddock, fonts: NEW_DESIGN_FONTS },
  { id: 'carbono', nombre: 'Carbono', descripcion: 'Fibra de carbono y dorado, con el podio en tarjetas.', draw: drawCarbon, fonts: NEW_DESIGN_FONTS },
  { id: 'cronometraje', nombre: 'Cronometraje', descripcion: 'Torre de tiempos tipo transmisión, con barra de puntos.', draw: drawTiming, fonts: NEW_DESIGN_FONTS },
];

// Las tipografías de la web (index.html) se cargan antes de dibujar: el canvas no espera a las que todavía no usó la página.
export const loadStandingsDesignFonts = async design => {
  if (!design?.fonts?.length || typeof document === 'undefined' || !document.fonts?.load) return;
  await Promise.all(design.fonts.map(font => document.fonts.load(font).catch(() => null)));
};

export const getStandingsImageDesign = id => standingsImageDesigns.find(design => design.id === id) || standingsImageDesigns[0];
