const express = require('express');
const importerController = require('../controllers/importerController');

const router = express.Router();
const requireAdmin = require('../middleware/requireAdmin');

router.post('/drivers', requireAdmin, importerController.importDrivers);
router.post('/registrations', requireAdmin, importerController.importRegistrations);

module.exports = router;
