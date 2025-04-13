const express = require('express');
const {
  getFuelLogs,
  getFuelLog,
  createFuelLog,
  updateFuelLog,
  deleteFuelLog,
  getRecentFuelLogs
} = require('../controllers/fuelLogs');

const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

// Protect all routes
router.use(protect);

// Get recent fuel logs for a driver
router.get('/recent', authorize('Driver'), getRecentFuelLogs);

// Routes for all authenticated users
router
  .route('/')
  .get(authorize('Fleet Manager', 'Driver'), getFuelLogs)
  .post(authorize('Driver'), createFuelLog);

router
  .route('/:id')
  .get(authorize('Fleet Manager', 'Driver'), getFuelLog)
  .put(authorize('Driver'), updateFuelLog)
  .delete(authorize('Fleet Manager'), deleteFuelLog);

module.exports = router; 