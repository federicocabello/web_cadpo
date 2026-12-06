const express = require('express');
const controller = require('../controllers/tiktokController');

const router = express.Router();

router.get('/reels', controller.getReels);
router.get('/reels/:id/portada', controller.getReelCover);

module.exports = router;
