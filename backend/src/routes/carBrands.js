const express = require('express');
const carBrandsController = require('../controllers/carBrandsController');
const uploadCarBrandLogo = require('../middleware/uploadCarBrandLogo');

const router = express.Router();
const requireAdmin = require('../middleware/requireAdmin');

router.get('/', carBrandsController.getAll);
router.post('/', requireAdmin, uploadCarBrandLogo.single('logo'), carBrandsController.create);
router.put('/:id', requireAdmin, uploadCarBrandLogo.single('logo'), carBrandsController.update);
router.delete('/:id', requireAdmin, carBrandsController.remove);

module.exports = router;
