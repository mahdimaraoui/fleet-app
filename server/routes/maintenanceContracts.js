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
  getCompletedContracts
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
  .get(authorize('Technician'), getAssignedContracts);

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
    async (req, res) => {
      try {
        // Parse the form data from the request body
        const maintenanceData = JSON.parse(req.body.formData);

        // Get file information from the upload
        const attachments = req.files ? req.files.map(file => ({
          name: file.originalname,
          url: `/uploads/${file.filename}`,
          mimeType: file.mimetype,
          size: file.size,
          uploadedBy: req.user.id,
          uploadDate: new Date()
        })) : [];

        // Create the maintenance contract with attachments
        const maintenanceContract = new MaintenanceContract({
          ...maintenanceData,
          attachments,
          createdBy: req.user.id
        });

        await maintenanceContract.save();

        res.status(201).json({
          success: true,
          data: maintenanceContract
        });
      } catch (error) {
        console.error('Error creating maintenance contract:', error);
        res.status(500).json({
          success: false,
          message: 'Error creating maintenance contract',
          error: error.message
        });
      }
    }
  );

router
  .route('/:id')
  .get(authorize('Admin', 'Fleet Manager', 'Technician'), getMaintenanceContract)
  .put(
    authorize('Admin', 'Fleet Manager'),
    uploadMiddleware.handleUpload(uploadMiddleware.maintenanceAttachments),
    updateMaintenanceContract
  )
  .delete(
    authorize('Fleet Manager'),
    async (req, res) => {
      try {
        const contract = await MaintenanceContract.findById(req.params.id);
        
        if (!contract) {
          return res.status(404).json({
            success: false,
            message: 'Maintenance contract not found'
          });
        }

        // Delete associated files if they exist
        if (contract.attachments && contract.attachments.length > 0) {
          contract.attachments.forEach(attachment => {
            const filePath = path.join(__dirname, '..', 'uploads', attachment.url.split('/').pop());
            if (fs.existsSync(filePath)) {
              fs.unlinkSync(filePath);
            }
          });
        }

        await contract.deleteOne();

        res.status(200).json({
          success: true,
          message: 'Maintenance contract deleted successfully'
        });
      } catch (error) {
        console.error('Error deleting maintenance contract:', error);
        res.status(500).json({
          success: false,
          message: 'Error deleting maintenance contract',
          error: error.message
        });
      }
    }
  );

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