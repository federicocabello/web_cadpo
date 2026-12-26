const express = require('express');
const router = express.Router();
const c = require('../controllers/eventsController');
const requireAdmin = require('../middleware/requireAdmin');
const uploadRegistrationImages = require('../middleware/uploadRegistrationImages');

router.get('/',           c.getAll);
router.get('/proximas',   c.getUpcoming);
router.get('/:idcampeonato/:ronda/banners', c.getBanners);
router.post('/:idcampeonato/:ronda/banners', requireAdmin, uploadRegistrationImages.array('banners', 10), c.uploadBanners);
router.delete('/:idcampeonato/:ronda/banners/:filename', requireAdmin, c.removeBanner);
router.patch('/:idcampeonato/:ronda/multipliers', requireAdmin, c.updateMultipliers);
router.patch('/:idcampeonato/:ronda/laps', requireAdmin, c.updateRaceLaps);
router.patch('/:idcampeonato/:ronda/results-visibility', requireAdmin, c.updateResultsVisibility);
router.patch('/:idcampeonato/:ronda/appeal-deadline', requireAdmin, c.updateAppealDeadline);
router.patch('/:idcampeonato/:ronda/results-confirmation', requireAdmin, c.updateResultsConfirmation);
router.patch('/:idcampeonato/:ronda/result-notes', requireAdmin, c.updateResultNotes);
router.patch('/:idcampeonato/:ronda/home-visibility', requireAdmin, c.updateHomeVisibility);
router.post('/batch', requireAdmin, c.createBatch);
router.post('/', requireAdmin, c.create);
router.put('/:oldIdcampeonato/:oldRonda', requireAdmin, c.update);
router.delete('/:idcampeonato/:ronda', requireAdmin, c.remove);

module.exports = router;
