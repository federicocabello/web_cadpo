const express = require('express');
const controller = require('../controllers/championshipFilesController');
const requireAdmin = require('../middleware/requireAdmin');
const uploadReplayChunk = require('../middleware/uploadReplayChunk');
const { uploadChunk } = require('../controllers/replaysController');

const router = express.Router();

router.get('/download/:token', controller.download);
router.get('/counts', requireAdmin, controller.counts);
router.get('/:id', requireAdmin, controller.list);
router.post('/:id/upload/init', requireAdmin, controller.initUpload);
router.post('/:id/upload/:uploadId/chunk', requireAdmin, uploadReplayChunk.single('chunk'), uploadChunk);
router.post('/:id/upload/:uploadId/complete', requireAdmin, controller.completeUpload);
router.post('/:id/:fileId/link', requireAdmin, controller.createLink);
router.delete('/:id/:fileId', requireAdmin, controller.remove);

module.exports = router;
