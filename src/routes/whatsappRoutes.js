const express = require('express');
const whatsappController = require('../controllers/whatsappController');
const { verifyWebhookSignature } = require('../middleware/webhookSignatureMiddleware');
const { authenticateToken, requireRole } = require('../middleware/authMiddleware');
const router = express.Router();

router
    .get('/', whatsappController.verifyToken)
    .post('/', verifyWebhookSignature, whatsappController.receivedMessage)
    .post('/send', authenticateToken, requireRole('admin', 'supervisor'), whatsappController.sendTemplateData)
    .post('/cleanup-thread', authenticateToken, requireRole('admin'), whatsappController.cleanupUserThread)
    .get('/conversations', authenticateToken, whatsappController.getConversations)
    .get('/messages/:phoneNumber', authenticateToken, whatsappController.getMessages);

module.exports = router;

