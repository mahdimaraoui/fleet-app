const express = require('express');
const {
  getMaintenanceReports,
  getMaintenanceReport,
  createMaintenanceReport,
  updateMaintenanceReport,
  deleteMaintenanceReport
} = require('../controllers/maintenanceReports');

const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

// Protect all routes
router.use(protect);

// Routes for drivers to submit and view their reports
router
  .route('/')
  .get(authorize('Fleet Manager', 'Driver'), getMaintenanceReports)
  .post(authorize('Driver'), createMaintenanceReport);

router
  .route('/:id')
  .get(authorize('Fleet Manager', 'Driver'), getMaintenanceReport)
  .put(authorize('Fleet Manager'), updateMaintenanceReport)
  .delete(authorize('Fleet Manager'), deleteMaintenanceReport);

module.exports = router; 