const express = require('express');
const router = express.Router();
const requireAdmin = require('../middleware/requireAdmin');
const uploadImage = require('../middleware/uploadRegistrationImages');
const carsController = require('../controllers/carsController');

router.get('/', carsController.getAll);
router.get('/:id', carsController.getById);
router.post('/', requireAdmin, carsController.create);
router.put('/:id', requireAdmin, carsController.update);
router.delete('/:id', requireAdmin, carsController.remove);
router.put('/:id/photo', requireAdmin, uploadImage.single('foto'), carsController.updatePhoto);
router.delete('/:id/photo', requireAdmin, carsController.removePhoto);

module.exports = router;
