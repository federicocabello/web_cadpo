const path = require('path');
const multer = require('multer');
const router = require('express').Router();
const controller = require('../controllers/workshopController');
const { uploadChunk } = require('../controllers/replaysController');
const requireAdmin = require('../middleware/requireAdmin');
const uploadReplayChunk = require('../middleware/uploadReplayChunk');

const texture = multer({
  storage: multer.memoryStorage(),
  fileFilter: (req, file, cb) => {
    const valid = ['.webp', '.png', '.jpg', '.jpeg'].includes(path.extname(file.originalname).toLowerCase());
    cb(valid ? null : Object.assign(new Error('La textura debe ser WEBP, PNG o JPG'), { status: 400 }), valid);
  },
  limits: { fileSize: 20 * 1024 * 1024, files: 1 },
}).single('imagen');
const receiveTexture = (req, res, next) => texture(req, res, error => {
  if (error) return res.status(400).json({ error: error.code === 'LIMIT_FILE_SIZE' ? 'La textura no puede superar 20 MB' : error.message });
  next();
});

const sound = multer({
  storage: multer.memoryStorage(),
  fileFilter: (req, file, cb) => {
    const valid = path.extname(file.originalname).toLowerCase() === '.mp3';
    cb(valid ? null : Object.assign(new Error('El sonido debe ser un MP3'), { status: 400 }), valid);
  },
  limits: { fileSize: 8 * 1024 * 1024, files: 1 }, // el hosting no recibe pedidos más grandes
}).single('sonido');
const receiveSound = (req, res, next) => sound(req, res, error => {
  if (error) return res.status(400).json({ error: error.code === 'LIMIT_FILE_SIZE' ? 'El MP3 no puede superar 8 MB' : error.message });
  next();
});

router.get('/', controller.getPublic);
router.post('/pase', controller.openSession);
router.post('/archivo', controller.sendFile);
router.get('/admin', requireAdmin, controller.getAdmin);
router.get('/admin/models', requireAdmin, controller.listModels);
router.put('/admin/championships/:id', requireAdmin, controller.saveChampionship);
router.put('/admin/championships/:id/sound', requireAdmin, receiveSound, controller.setSound);
router.delete('/admin/championships/:id/sound', requireAdmin, controller.removeSound);
router.post('/admin/cars/:id/model/init', requireAdmin, controller.initModel);
router.post('/admin/cars/:id/model/:uploadId/chunk', requireAdmin, uploadReplayChunk.single('chunk'), uploadChunk);
router.post('/admin/cars/:id/model/:uploadId/complete', requireAdmin, controller.completeModel);
router.delete('/admin/cars/:id/model', requireAdmin, controller.removeModel);
router.put('/admin/cars/:id/front', requireAdmin, controller.setFrontOpening);
router.put('/admin/cars/:id/rims', requireAdmin, controller.setRims);
router.put('/admin/cars/:id/textures/:tipo', requireAdmin, receiveTexture, controller.setTexture);
router.delete('/admin/cars/:id/textures/:tipo', requireAdmin, controller.removeTexture);

module.exports = router;
