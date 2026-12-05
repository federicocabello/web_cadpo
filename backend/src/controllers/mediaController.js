const fs = require('fs/promises');
const path = require('path');
const slugify = require('../utils/slugify');

const publicDir = require('../utils/publicDir');
const { hasSound, isRegistrationVideo } = require('../utils/registrationVideos');
const imageExtensions = new Set(['.avif', '.webp', '.jpg', '.jpeg', '.png']);

const toPublicUrl = filePath => {
  const relative = path.relative(publicDir, filePath).replace(/\\/g, '/');
  return `/${relative}`;
};

const getChampionshipImages = async (req, res, next) => {
  try {
    const { categoria, temporada } = req.query;

    if (!categoria || !temporada) {
      return res.status(400).json({ error: 'categoria y temporada son requeridos' });
    }

    const categorySlug = slugify(categoria);
    const seasonSlug = `temporada-${slugify(temporada)}`;
    const targetDir = path.join(publicDir, 'media', 'campeonatos', categorySlug, seasonSlug);

    let files = [];
    try {
      files = await fs.readdir(targetDir, { withFileTypes: true });
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
    }

    const images = files
      .filter(file => file.isFile() && imageExtensions.has(path.extname(file.name).toLowerCase()))
      .map(file => toPublicUrl(path.join(targetDir, file.name)));

    res.json({
      data: images,
      total: images.length,
      path: `/media/campeonatos/${categorySlug}/${seasonSlug}`,
    });
  } catch (err) {
    next(err);
  }
};

const getRegistrationImages = async (req, res, next) => {
  try {
    const { categoria, temporada } = req.query;
    if (!categoria || !temporada) {
      return res.status(400).json({ error: 'categoria y temporada son requeridos' });
    }

    const categorySlug = slugify(categoria);
    const seasonSlug = `temporada-${slugify(temporada)}`;
    const targetDir = path.join(publicDir, 'media', 'inscripciones', categorySlug, seasonSlug);
    let files = [];
    try {
      files = await fs.readdir(targetDir, { withFileTypes: true });
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
    }

    const images = files
      .filter(file => file.isFile() && imageExtensions.has(path.extname(file.name).toLowerCase()))
      .map(file => toPublicUrl(path.join(targetDir, file.name)));

    res.json({
      data: images,
      total: images.length,
      videos: files
        .filter(file => file.isFile() && isRegistrationVideo(file.name))
        .map(file => ({ url: `/api/media/registration-videos/${categorySlug}/${seasonSlug}/${encodeURIComponent(file.name)}/play`, sonido: hasSound(file.name) })),
      path: `/media/inscripciones/${categorySlug}/${seasonSlug}`,
    });
  } catch (err) {
    next(err);
  }
};

// La CDN de Hostinger lee los .mp4 estáticos desde el principio en cada salto y a veces se cuelga.
// Por la API (y con una URL que no termina en .mp4) deja pasar los pedidos parciales directo al servidor.
const playRegistrationVideo = (req, res, next) => {
  const { categoria, temporada, archivo } = req.params;
  if (![categoria, temporada].every(value => /^[a-z0-9-]+$/.test(value)) || path.basename(archivo) !== archivo || !isRegistrationVideo(archivo)) {
    return res.status(400).json({ error: 'Video inválido' });
  }
  res.set('Cache-Control', 'private, max-age=86400');
  return res.sendFile(archivo, { root: path.join(publicDir, 'media', 'inscripciones', categoria, temporada), cacheControl: false }, error => {
    if (!error || res.headersSent) return;
    res.removeHeader('Cache-Control');
    if (error.status === 404) res.status(404).json({ error: 'Video no encontrado' });
    else next(error);
  });
};

module.exports = { getChampionshipImages, getRegistrationImages, playRegistrationVideo };
