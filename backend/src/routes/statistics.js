const router = require('express').Router();
const statisticsController = require('../controllers/statisticsController');
const requireAdmin = require('../middleware/requireAdmin');

router.get('/', statisticsController.getOverview);
router.get('/drivers', statisticsController.searchDrivers);
router.get('/drivers/:id', statisticsController.getDriverStatistics);
router.get('/manual-titles', requireAdmin, statisticsController.listManualTitles);
router.post('/manual-titles', requireAdmin, statisticsController.createManualTitle);
router.delete('/manual-titles/:id', requireAdmin, statisticsController.removeManualTitle);

module.exports = router;
