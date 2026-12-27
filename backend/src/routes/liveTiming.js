const express = require('express');
const controller = require('../controllers/liveTimingController');
const liveTrack = require('../controllers/liveTrackController');

const router = express.Router();

router.get('/', controller.getLiveTiming);
router.get('/servidores', liveTrack.getServers);
router.get('/autos', liveTrack.getCars);
router.get('/mapa', liveTrack.getMap);

module.exports = router;
