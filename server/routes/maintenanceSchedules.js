const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middleware/auth');
const {
  getMaintenanceSchedules,
  getVehicleSchedules,
  getDueMaintenanceTasks,
  createMaintenanceSchedule,
  updateMaintenanceSchedule,
  deleteMaintenanceSchedule,
  completeMaintenanceTask,
  repairSchedules
} = require('../controllers/maintenanceSchedules');

// Protected routes
router.use(protect);

// Get all maintenance schedules
router.get('/', getMaintenanceSchedules);

// Get due maintenance tasks
router.route('/due').get(getDueMaintenanceTasks);

// Get vehicle specific schedules
router.get('/vehicle/:vehicleId', getVehicleSchedules);

// Repair stuck schedules
router.get('/repair', authorize('Fleet Manager'), repairSchedules);

// Create new maintenance schedule
router.post('/', authorize('Fleet Manager'), createMaintenanceSchedule);

// Update maintenance schedule
router.put('/:id', authorize('Fleet Manager'), updateMaintenanceSchedule);

// Delete maintenance schedule
router.delete('/:id', authorize('Fleet Manager'), deleteMaintenanceSchedule);

// Mark maintenance task as completed
router.put('/:id/complete', authorize('Fleet Manager'), completeMaintenanceTask);

module.exports = router; 