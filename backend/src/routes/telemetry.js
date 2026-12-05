const express = require('express');
const controller = require('../controllers/telemetryController');

const router = express.Router();

// El agente del servidor de AC envía vueltas de hasta algunos cientos de KB.
router.post('/ingest', express.json({ limit: '8mb' }), controller.ingestLap);
router.get('/laps', controller.getLaps);
router.get('/laps/:id', controller.getLap);

module.exports = router;
