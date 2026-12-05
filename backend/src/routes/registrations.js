const express = require('express');
const router = express.Router();
const requireAdmin = require('../middleware/requireAdmin');
const registrationsController = require('../controllers/registrationsController');

router.get('/', registrationsController.getAll);
router.post('/', requireAdmin, registrationsController.create);
router.put('/bulk', requireAdmin, registrationsController.updateBulk);
router.patch('/:idcampeonato/:idpiloto/payment', requireAdmin, registrationsController.updatePayment);
router.delete('/:idcampeonato/:idpiloto', requireAdmin, registrationsController.remove);

module.exports = router;
