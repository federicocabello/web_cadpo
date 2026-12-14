const express = require('express');
const router = express.Router();
const requireAdmin = require('../middleware/requireAdmin');
const carsController = require('../controllers/carsController');

router.get('/', carsController.getAll);
router.get('/:id', carsController.getById);
router.post('/', requireAdmin, carsController.create);
router.put('/:id', requireAdmin, carsController.update);
router.delete('/:id', requireAdmin, carsController.remove);

module.exports = router;
