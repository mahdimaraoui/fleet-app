const express = require('express');
const path = require('path');
const fs = require('fs');
const {
  getMaintenanceContracts,
  getMaintenanceContract,
  createMaintenanceContract,
  updateMaintenanceContract,
  deleteMaintenanceContract,
  addWorkLog,
  getVehicleMaintenanceHistory,
  getTechnicianTasks
} = require('../controllers/maintenanceContracts');

const {
  getAssignedContracts,
  updateContractStatus,
  getCompletedContracts,
  getNewlyAssignedContracts
} = require('../controllers/technician');

const { protect, authorize } = require('../middleware/auth');
const uploadMiddleware = require('../middleware/upload');
const MaintenanceContract = require('../models/MaintenanceContract');

const router = express.Router();

// Protect all routes
router.use(protect);

// Technician specific routes
router
  .route('/assigned')
  .get(authorize('Technician'), (req, res, next) => {
    // If the newlyAssigned query param is true, use the special handler for notifications
    if (req.query.newlyAssigned === 'true') {
      return getNewlyAssignedContracts(req, res, next);
    }
    // Otherwise use the regular handler
    return getAssignedContracts(req, res, next);
  });

router
  .route('/completed')
  .get(authorize('Technician'), getCompletedContracts);

router
  .route('/:id/update-status')
  .put(
    authorize('Technician'),
    uploadMiddleware.handleUpload(uploadMiddleware.maintenanceAttachments),
    updateContractStatus
  );

// Regular maintenance contract routes
router
  .route('/')
  .get(authorize('Admin', 'Fleet Manager', 'Technician'), getMaintenanceContracts)
  .post(
    authorize('Admin', 'Fleet Manager'),
    uploadMiddleware.handleUpload(uploadMiddleware.maintenanceAttachments),
    createMaintenanceContract
  );

router
  .route('/:id')
  .get(authorize('Admin', 'Fleet Manager', 'Technician'), getMaintenanceContract)
  .put(
    authorize('Admin', 'Fleet Manager', 'Technician'),
    uploadMiddleware.handleUpload(uploadMiddleware.maintenanceAttachments),
    updateMaintenanceContract
  )
  .delete(authorize('Fleet Manager'), deleteMaintenanceContract);

// Add attachment delete route
router
  .route('/:id/attachments/:attachmentId')
  .delete(authorize('Admin', 'Fleet Manager', 'Technician'), async (req, res) => {
    try {
      const { id, attachmentId } = req.params;
      const userId = req.user._id;
      const userRole = req.user.role;
      
      // Find the contract
      const contract = await MaintenanceContract.findById(id);
      if (!contract) {
        return res.status(404).json({
          success: false,
          message: 'Maintenance contract not found'
        });
      }
      
      // Check authorization
      const isAdmin = userRole === 'Admin';
      const isTechnician = userRole === 'Technician' && contract.technician && 
                           contract.technician.toString() === userId.toString();
      const isFleetManager = userRole === 'Fleet Manager';
      
      if (!isAdmin && !isTechnician && !isFleetManager) {
        return res.status(403).json({
          success: false,
          message: 'You are not authorized to delete attachments from this maintenance contract'
        });
      }
      
      // Find attachment in the contract
      const attachmentIndex = contract.attachments.findIndex(
        attachment => attachment._id.toString() === attachmentId
      );
      
      if (attachmentIndex === -1) {
        return res.status(404).json({
          success: false,
          message: 'Attachment not found in this maintenance contract'
        });
      }
      
      // Get the attachment to remove
      const attachmentToRemove = contract.attachments[attachmentIndex];
      
      // Remove attachment from the contract
      contract.attachments.splice(attachmentIndex, 1);
      await contract.save();
      
      // Try to delete the file from the filesystem
      try {
        const filePath = path.join(__dirname, '..', attachmentToRemove.url);
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
      } catch (fileError) {
        console.error('Error deleting file:', fileError);
        // Continue even if file deletion fails
      }
      
      return res.status(200).json({
        success: true,
        message: 'Attachment deleted successfully',
        data: contract
      });
    } catch (error) {
      console.error('Error deleting attachment:', error);
      return res.status(500).json({
        success: false,
        message: error.message || 'Server error'
      });
    }
  });

// Work logs routes
router
  .route('/:id/logs')
  .post(authorize('Admin', 'Fleet Manager', 'Technician'), addWorkLog);

// Vehicle maintenance history
router
  .route('/vehicle/:vehicleId')
  .get(getVehicleMaintenanceHistory);

// Technician tasks
router
  .route('/technician/:technicianId')
  .get(authorize('Admin', 'Fleet Manager', 'Technician'), getTechnicianTasks);

module.exports = router; 