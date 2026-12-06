const { listReels, getCover } = require('../services/tiktokReels');

const getReels = async (req, res, next) => {
  try {
    res.set('Cache-Control', 'public, max-age=300');
    res.json({ data: await listReels() });
  } catch (err) {
    next(err);
  }
};

const getReelCover = async (req, res, next) => {
  try {
    const cover = await getCover(req.params.id);
    if (!cover) return res.status(404).json({ error: 'Portada no disponible' });
    res.set('Cache-Control', 'public, max-age=604800, immutable');
    res.type(cover.type).send(cover.image);
  } catch (err) {
    next(err);
  }
};

module.exports = { getReels, getReelCover };
