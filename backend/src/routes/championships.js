const express = require('express');
const router = express.Router();
const c = require('../controllers/championshipsController');
const uploadChampionshipRules = require('../middleware/uploadChampionshipRules');
const requireAdmin = require('../middleware/requireAdmin');

router.get('/',                         c.getAll);
router.get('/latest-active-standings',  c.getLatestActiveStandings);
router.get('/:id',                      c.getById);
router.get('/:id/standings',            c.getStandings);
router.get('/:id/calendario',           c.getCalendar);
router.get('/:id/premios',              c.getPrizes);
router.put('/:id/premios', requireAdmin, c.savePrizes);
router.get('/:id/puntajes',             c.getScoring);
router.put('/:id/puntajes', requireAdmin, c.saveScoring);
router.get('/:id/lastres-debut',         c.getDebutBallasts);
router.put('/:id/lastres-debut', requireAdmin, c.saveDebutBallasts);
router.get('/:id/apercibimientos',       c.getWarnings);
router.put('/:id/apercibimientos', requireAdmin, c.saveWarnings);
router.put('/:id/apercibimientos/cumplimiento', requireAdmin, c.setWarningFulfillment);
router.get('/:id/inscriptos',           c.getEnrolled);
router.patch('/:id/inicio', requireAdmin, c.setHomeVisibility);
router.put('/:id/excluidos/:idpiloto', requireAdmin, c.setDriverExclusion);
router.get('/:id/sanciones-clasificacion', c.getQualifyingBans);
router.put('/:id/sanciones-clasificacion', requireAdmin, c.saveQualifyingBans);
// El reglamento llega con el formulario del campeonato; si pesa de más, se avisa con un mensaje claro.
const receiveRules = (req, res, next) => uploadChampionshipRules.single('reglamento')(req, res, error => {
  if (error?.code === 'LIMIT_FILE_SIZE') error.publicMessage = 'El reglamento puede pesar hasta 40 MB';
  next(error);
});

router.post('/', requireAdmin, receiveRules, c.create);
router.put('/:id', requireAdmin, receiveRules, c.update);
router.delete('/:id', requireAdmin, c.remove);

module.exports = router;
