const crypto = require('crypto');
const metaAudios = require('../services/metaAudios');

// GET /api/meta/webhook: verificación que hace Meta al configurar el webhook.
const verificarWebhook = (req, res) => {
  const token = process.env.META_WEBHOOK_VERIFY_TOKEN;
  if (token && req.query['hub.mode'] === 'subscribe' && req.query['hub.verify_token'] === token) {
    return res.status(200).type('text/plain').send(String(req.query['hub.challenge'] || ''));
  }
  return res.sendStatus(403);
};

// POST /api/meta/webhook: Meta espera un 200 rápido; los audios se guardan después.
const recibirWebhook = (req, res) => {
  if (!metaAudios.firmaValida(req.body, req.get('x-hub-signature-256'))) return res.sendStatus(401);
  let body;
  try { body = JSON.parse(req.body.toString('utf8')); } catch { return res.sendStatus(400); }
  res.sendStatus(200);
  metaAudios.registrarWebhook(body)
    .then(() => metaAudios.limpiar())
    .catch(err => console.error('Webhook de Meta:', err.message));
};

// Las rutas de lectura las usa solo la PC de CADPO, con la clave compartida META_AUDIOS_KEY.
const requireClave = (req, res, next) => {
  const clave = process.env.META_AUDIOS_KEY;
  const recibida = String(req.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const a = Buffer.from(String(clave || '')), b = Buffer.from(recibida);
  if (!clave || a.length !== b.length || !crypto.timingSafeEqual(a, b)) return res.sendStatus(401);
  next();
};

const listarAudios = async (req, res, next) => {
  try {
    const estado = ['pendiente', 'listo', 'error', 'procesado'].includes(req.query.estado) ? req.query.estado : null;
    res.set('Cache-Control', 'no-store');
    res.json({ data: await metaAudios.listar({ estado }) });
  } catch (err) { next(err); }
};

const descargarAudio = async (req, res, next) => {
  try {
    const a = await metaAudios.archivo(Number(req.params.id));
    if (!a) return res.status(404).json({ error: 'Audio no disponible' });
    res.set('Cache-Control', 'no-store');
    res.type(a.mime).sendFile(a.ruta);
  } catch (err) { next(err); }
};

const marcarProcesado = async (req, res, next) => {
  try {
    const ok = await metaAudios.marcarProcesado(Number(req.params.id));
    res.status(ok ? 200 : 404).json({ ok });
  } catch (err) { next(err); }
};

module.exports = { verificarWebhook, recibirWebhook, requireClave, listarAudios, descargarAudio, marcarProcesado };
