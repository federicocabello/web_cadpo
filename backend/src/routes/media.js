const express = require('express');
const router = express.Router();
const mediaController = require('../controllers/mediaController');

router.get('/championship-images', mediaController.getChampionshipImages);
router.get('/registration-images', mediaController.getRegistrationImages);
router.get('/registration-videos/:categoria/:temporada/:archivo/play', mediaController.playRegistrationVideo);

module.exports = router;
