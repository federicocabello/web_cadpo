const pool = require('../config/db');
const { createSmtpTransport, formatArgentinaDateTime, smtpConfigured, toAsciiHtml } = require('./ayrtonAudit');

const enabled = () => (
  String(process.env.PAINTINGS_EMAIL_NOTIFICATIONS || 'true').toLowerCase() !== 'false'
  && smtpConfigured()
);

const recipient = () => (
  process.env.PAINTINGS_NOTIFY_EMAIL || process.env.LIVE_MONITOR_EMAIL || 'fede.cabello@hotmail.com'
);

const formatSize = bytes => {
  const size = Number(bytes) || 0;
  return size >= 1024 * 1024
    ? `${(size / 1024 / 1024).toFixed(1).replace('.', ',')} MB`
    : `${Math.max(1, Math.round(size / 1024))} KB`;
};

// Un solo correo por entrega, aunque traiga varios archivos.
const notifyPaintingUpload = async ({ championshipId, driverId, files }) => {
  if (!enabled()) return { sent: false, reason: 'not_configured' };

  const [[entry]] = await pool.query(
    `SELECT p.nombre AS piloto, i.numero, am.marca, a.modelo, cat.categoria, c.temporada,
            (SELECT COUNT(*) FROM pinturas_archivos pa
             WHERE pa.idcampeonato = i.idcampeonato AND pa.idpiloto = i.idpiloto) AS total
     FROM inscriptos i
     JOIN pilotos p ON p.id = i.idpiloto
     JOIN campeonatos c ON c.id = i.idcampeonato
     JOIN categorias cat ON cat.id = c.idcategoria
     LEFT JOIN autos a ON a.id = i.idauto
     LEFT JOIN autos_marcas am ON am.id = a.marca
     WHERE i.idcampeonato = ? AND i.idpiloto = ? LIMIT 1`,
    [championshipId, driverId]
  );
  if (!entry) return { sent: false, reason: 'not_found' };

  const championship = `${entry.categoria} T${entry.temporada}`;
  const car = [entry.marca, entry.modelo].filter(Boolean).join(' ');
  const details = [
    ['Piloto', entry.piloto],
    ['Campeonato', championship],
    ['Número', Number(entry.numero) > 0 ? `#${entry.numero}` : 'Sin asignar'],
    ['Auto', car || 'Sin asignar'],
    ['Fecha', formatArgentinaDateTime(new Date())],
    ['Total entregado', `${entry.total} archivo${Number(entry.total) === 1 ? '' : 's'}`],
  ];
  const fileLines = files.map(file => `${file.name} (${formatSize(file.size)})`);
  const where = 'Para descargarla: Administración > Pinturas > Entregas recibidas.';

  await createSmtpTransport().sendMail({
    from: process.env.SMTP_FROM,
    to: recipient(),
    subject: `Pintura nueva: ${entry.piloto} - ${championship}`,
    text: [
      `${entry.piloto} subió su pintura.`,
      '',
      ...details.map(([label, value]) => `${label}: ${value}`),
      '',
      'Archivos:',
      ...fileLines.map(line => `- ${line}`),
      '',
      where,
    ].join('\n'),
    html: `<!doctype html>
<html><head><meta charset="utf-8"></head>
<body style="margin:0;background:#15171d;color:#f5f7fa;font-family:Arial,sans-serif">
  <div style="max-width:680px;margin:0 auto;padding:24px">
    <div style="border-top:3px solid #e63946;background:#20232a;padding:20px">
      <div style="font-size:11px;letter-spacing:3px;color:#8d939c">CADPO PINTURAS</div>
      <div style="margin-top:4px;font-size:24px;font-weight:800">${toAsciiHtml(`${entry.piloto} subió su pintura`)}</div>
    </div>
    <div style="padding:22px;background:#191c22">
      <table style="border-collapse:collapse;font-size:14px;color:#f5f7fa">
        ${details.map(([label, value]) => `<tr><td style="padding:4px 18px 4px 0;color:#8d939c">${toAsciiHtml(label)}</td><td style="padding:4px 0;font-weight:700">${toAsciiHtml(value)}</td></tr>`).join('\n        ')}
      </table>
      <p style="margin:20px 0 6px;font-size:11px;font-weight:700;letter-spacing:1.5px;color:#e63946">ARCHIVOS</p>
      <p style="margin:0 0 20px;line-height:1.7">${toAsciiHtml(fileLines.join('\n'))}</p>
      <p style="margin:0;border-top:1px solid #343a43;padding-top:14px;font-size:13px;color:#b7bdc7">${toAsciiHtml(where)}</p>
    </div>
  </div>
</body></html>`,
  });
  return { sent: true };
};

module.exports = { notifyPaintingUpload };
