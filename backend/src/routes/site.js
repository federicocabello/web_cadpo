const path = require('path');
const multer = require('multer');
const router = require('express').Router();
const controller = require('../controllers/siteController');
const requireAdmin = require('../middleware/requireAdmin');

const upload = (extensions, message, fileSize, files) => multer({
  storage: multer.memoryStorage(),
  fileFilter: (req, file, cb) => {
    if (!extensions.has(path.extname(file.originalname).toLowerCase())) {
      cb(Object.assign(new Error(message), { status: 400 }));
      return;
    }
    cb(null, true);
  },
  limits: { fileSize, files },
});
const images = upload(new Set(['.avif', '.webp', '.jpg', '.jpeg', '.png', '.gif']), 'Las imágenes deben ser AVIF, WEBP, JPG, PNG o GIF', 15 * 1024 * 1024, 40);
const songs = upload(new Set(['.mp3']), 'La canción tiene que ser un MP3', 30 * 1024 * 1024, 1);

// Muestra un error claro si el archivo es muy grande, en vez del mensaje de multer.
const receive = middleware => (req, res, next) => middleware(req, res, error => {
  if (error?.code === 'LIMIT_FILE_SIZE') return res.status(400).json({ error: 'El archivo supera el tamaño permitido (imágenes 15 MB, canción 30 MB)' });
  if (error?.code === 'LIMIT_FILE_COUNT') return res.status(400).json({ error: 'Podés subir hasta 40 imágenes por vez' });
  if (error) return res.status(error.status || 400).json({ error: error.message });
  next();
});

router.get('/settings', controller.getSettings);
router.put('/settings', requireAdmin, controller.updateSettings);
router.get('/wrapped', controller.getWrapped);
router.get('/wrapped/admin', requireAdmin, controller.getWrappedAdmin);
router.post('/wrapped/:anio/images', requireAdmin, receive(images.array('imagenes', 40)), controller.addImages);
router.delete('/wrapped/images/:id', requireAdmin, controller.removeImage);
router.put('/wrapped/images/:id/move', requireAdmin, controller.moveImage);
router.post('/wrapped/:anio/song', requireAdmin, receive(songs.single('cancion')), controller.setSong);
router.delete('/wrapped/:anio/song', requireAdmin, controller.removeSong);
router.put('/wrapped/:anio/estreno', requireAdmin, controller.setRelease);

module.exports = router;
