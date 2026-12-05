const express = require('express');
const router = express.Router();
const requireAdmin = require('../middleware/requireAdmin');
const carsController = require('../controllers/carsController');
const uploadCarMedia = require('../middleware/uploadCarMedia');

router.get('/', carsController.getAll);
router.get('/:id', carsController.getById);
router.post(
  '/',
  requireAdmin,
  uploadCarMedia.fields([
    { name: 'imagen', maxCount: 1 },
  ]),
  carsController.create
);
router.put(
  '/:id',
  requireAdmin,
  uploadCarMedia.fields([
    { name: 'imagen', maxCount: 1 },
  ]),
  carsController.update
);
router.delete('/:id', requireAdmin, carsController.remove);

module.exports = router;
