const pool = require('../config/db');
const ensureCircuitLayouts = require('../utils/ensureCircuitLayouts');

const SERIES = ['x', 'y', 'z', 'izq', 'der', 'v'];
const isFraction = value => Number.isFinite(value) && value >= 0 && value <= 1;
const text = (value, length) => String(value || '').trim().slice(0, length);

const getCircuitId = req => {
  const id = Number(req.params.id);
  return Number.isInteger(id) && id > 0 ? id : null;
};

// Devuelve solo los campos conocidos, o null si algo no es válido.
const normalizeLayout = body => {
  const count = Array.isArray(body?.x) ? body.x.length : 0;
  if (count < 50 || count > 2000) return null;
  if (SERIES.some(key => !Array.isArray(body[key]) || body[key].length !== count || body[key].some(value => !Number.isInteger(value) || Math.abs(value) > 1000000))) return null;
  const sectors = Array.isArray(body.sectores) ? body.sectores : [];
  const corners = Array.isArray(body.curvas) ? body.curvas : [];
  const length = Number(body.largo);
  const rotation = Number(body.giro);
  if (!Number.isFinite(length) || length < 200 || length > 50000 || !Number.isFinite(rotation) || Math.abs(rotation) > 360) return null;
  if (sectors.length > 10 || sectors.some((value, index) => !isFraction(value) || value <= (sectors[index - 1] || 0))) return null;
  if (corners.length > 200 || corners.some(corner => !corner || ![corner.from, corner.apex, corner.to].every(isFraction) || !['D', 'I'].includes(corner.dir))) return null;
  return {
    pista: text(body.pista, 120), variante: text(body.variante, 120), giro: rotation, largo: Math.round(length), sectores: sectors,
    curvas: corners.map((corner, index) => ({
      n: index + 1, name: text(corner.name, 60), from: corner.from, apex: corner.apex, to: corner.to, dir: corner.dir, angle: Math.round(Number(corner.angle) || 0),
    })),
    ...Object.fromEntries(SERIES.map(key => [key, body[key]])),
  };
};

const getLayout = async (req, res, next) => {
  try {
    const id = getCircuitId(req);
    if (!id) return res.status(400).json({ error: 'Circuito inválido' });
    await ensureCircuitLayouts();
    const [[row]] = await pool.query('SELECT datos FROM circuito_recorridos WHERE idcircuito = ?', [id]);
    res.set('Cache-Control', 'no-cache');
    res.json({ data: row ? { id, ...JSON.parse(row.datos) } : null });
  } catch (err) {
    next(err);
  }
};

const saveLayout = async (req, res, next) => {
  try {
    const id = getCircuitId(req);
    const layout = normalizeLayout(req.body);
    if (!id || !layout) return res.status(400).json({ error: 'El recorrido no es válido' });
    const [[circuit]] = await pool.query('SELECT id FROM circuitos WHERE id = ?', [id]);
    if (!circuit) return res.status(404).json({ error: 'Circuito no encontrado' });
    await ensureCircuitLayouts();
    await pool.query(
      'INSERT INTO circuito_recorridos (idcircuito, datos) VALUES (?, ?) ON DUPLICATE KEY UPDATE datos = VALUES(datos)',
      [id, JSON.stringify(layout)],
    );
    res.json({ data: { id, ...layout }, message: 'Recorrido guardado' });
  } catch (err) {
    next(err);
  }
};

const removeLayout = async (req, res, next) => {
  try {
    const id = getCircuitId(req);
    if (!id) return res.status(400).json({ error: 'Circuito inválido' });
    await ensureCircuitLayouts();
    await pool.query('DELETE FROM circuito_recorridos WHERE idcircuito = ?', [id]);
    res.json({ message: 'Recorrido quitado' });
  } catch (err) {
    next(err);
  }
};

module.exports = { getLayout, saveLayout, removeLayout, normalizeLayout };
