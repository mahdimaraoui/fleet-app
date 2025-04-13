const express = require('express');
const {
  getMaintenanceRecords,
  getMaintenanceRecord,
  createMaintenanceRecord,
  updateMaintenanceRecord,
  deleteMaintenanceRecord
} = require('../controllers/maintenance');

const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

router
  .route('/')
  .get(protect, getMaintenanceRecords)
  .post(protect, createMaintenanceRecord);

router
  .route('/:id')
  .get(protect, getMaintenanceRecord)
  .put(protect, updateMaintenanceRecord)
  .delete(protect, authorize('Fleet Manager'), deleteMaintenanceRecord);

module.exports = router; 