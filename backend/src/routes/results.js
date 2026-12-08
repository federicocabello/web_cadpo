const express = require('express');
const router = express.Router();
const resultsController = require('../controllers/resultsController');
const practiceSanctions = require('../controllers/practiceSanctionsController');
const requireAdmin = require('../middleware/requireAdmin');
const uploadResultAppealVideo = require('../middleware/uploadResultAppealVideo');
const provisionalResults = require('../services/provisionalResults');

provisionalResults.start();

router.get('/', resultsController.getAll);
router.get('/appeals', resultsController.getAppeals);
router.post('/appeals', requireAdmin, uploadResultAppealVideo.single('video'), resultsController.createAppeal);
router.put('/appeals/:appealId', requireAdmin, uploadResultAppealVideo.single('video'), resultsController.updateAppeal);
router.patch('/appeals/:appealId/status', requireAdmin, resultsController.updateAppealStatus);
router.delete('/appeals/:appealId', requireAdmin, resultsController.removeAppeal);
router.get('/sanciones-entrenamiento', practiceSanctions.getAll);
router.post('/sanciones-entrenamiento', requireAdmin, practiceSanctions.create);
router.put('/sanciones-entrenamiento/:id', requireAdmin, practiceSanctions.update);
router.delete('/sanciones-entrenamiento/:id', requireAdmin, practiceSanctions.remove);
router.get('/servidor', requireAdmin, resultsController.getServerSessions);
router.get('/:id', resultsController.getById);
router.post('/', requireAdmin, resultsController.create);
router.post('/bulk', requireAdmin, resultsController.saveBulk);
router.put('/:id', requireAdmin, resultsController.update);
router.delete('/:id', requireAdmin, resultsController.remove);

module.exports = router;
