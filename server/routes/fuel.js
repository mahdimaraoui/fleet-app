const express = require('express');
const {
  getFuelLogs,
  getFuelLog,
  createFuelLog,
  updateFuelLog,
  deleteFuelLog
} = require('../controllers/fuel');

const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

router
  .route('/')
  .get(protect, getFuelLogs)
  .post(protect, authorize('Driver'), createFuelLog);

router
  .route('/:id')
  .get(protect, getFuelLog)
  .put(protect, updateFuelLog)
  .delete(protect, authorize('Fleet Manager'), deleteFuelLog);

module.exports = router; 