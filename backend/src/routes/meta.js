const express = require('express');
const controller = require('../controllers/metaController');

const router = express.Router();

// Webhook de mensajes de Instagram y Messenger. El cuerpo llega crudo para validar la firma de Meta.
router.get('/webhook', controller.verificarWebhook);
router.post('/webhook', express.raw({ type: '*/*', limit: '1mb' }), controller.recibirWebhook);

// Lectura privada de los audios guardados (PC de CADPO, con META_AUDIOS_KEY).
router.get('/audios', controller.requireClave, controller.listarAudios);
router.get('/audios/:id/archivo', controller.requireClave, controller.descargarAudio);
router.post('/audios/:id/procesado', controller.requireClave, controller.marcarProcesado);

module.exports = router;
