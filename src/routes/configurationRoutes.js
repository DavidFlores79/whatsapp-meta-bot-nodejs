const express = require('express');
const router = express.Router();
const configController = require('../controllers/configurationController');
const { authenticateToken, requireRole } = require('../middleware/authMiddleware');

// All configuration routes require authentication
router.use(authenticateToken);

/**
 * GET /api/v2/config
 * Get all configurations
 */
router.get('/', configController.getAllConfigurations);

/**
 * GET /api/v2/config/ticket-categories
 * Get ticket categories
 */
router.get('/ticket-categories', configController.getTicketCategories);

/**
 * PUT /api/v2/config/ticket-categories
 * Update ticket categories (admin only)
 */
router.put('/ticket-categories', requireRole('admin'), configController.updateTicketCategories);

/**
 * GET /api/v2/config/assistant
 * Get assistant configuration
 */
router.get('/assistant', configController.getAssistantConfig);

/**
 * PUT /api/v2/config/assistant
 * Update assistant configuration (admin only)
 */
router.put('/assistant', requireRole('admin'), configController.updateAssistantConfig);

/**
 * GET /api/v2/config/terminology
 * Get ticket terminology
 */
router.get('/terminology', configController.getTerminology);

/**
 * PUT /api/v2/config/terminology
 * Update ticket terminology (admin only)
 */
router.put('/terminology', requireRole('admin'), configController.updateTerminology);

/**
 * GET /api/v2/config/ticket-id-format
 * Get ticket ID format
 */
router.get('/ticket-id-format', configController.getTicketIdFormat);

/**
 * PUT /api/v2/config/ticket-id-format
 * Update ticket ID format (admin only)
 */
router.put('/ticket-id-format', requireRole('admin'), configController.updateTicketIdFormat);

/**
 * GET /api/v2/config/ticket-behavior
 * Get ticket behavior configuration
 */
router.get('/ticket-behavior', configController.getTicketBehavior);

/**
 * PUT /api/v2/config/ticket-behavior
 * Update ticket behavior configuration (admin only)
 */
router.put('/ticket-behavior', requireRole('admin'), configController.updateTicketBehavior);

/**
 * GET /api/v2/config/instructions-template
 * Get assistant instructions template
 */
router.get('/instructions-template', configController.getInstructionsTemplate);

/**
 * PUT /api/v2/config/instructions-template
 * Update assistant instructions template (admin only)
 */
router.put('/instructions-template', requireRole('admin'), configController.updateInstructionsTemplate);

/**
 * GET /api/v2/config/instructions-preview
 * Preview interpolated instructions
 */
router.get('/instructions-preview', configController.previewInstructions);

/**
 * GET /api/v2/config/presets
 * Get configuration presets
 */
router.get('/presets', configController.getPresets);

/**
 * POST /api/v2/config/presets/load
 * Load a preset configuration (admin only)
 */
router.post('/presets/load', requireRole('admin'), configController.loadPreset);

/**
 * POST /api/v2/config/reset
 * Reset all configurations to defaults (admin only)
 */
router.post('/reset', requireRole('admin'), configController.resetToDefaults);

module.exports = router;
