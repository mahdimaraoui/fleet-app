const Maintenance = require('../models/Maintenance');
const Vehicle = require('../models/Vehicle');
const User = require('../models/User');

// @desc    Get all maintenance records
// @route   GET /api/maintenance
// @access  Private
exports.getMaintenanceRecords = async (req, res) => {
  try {
    let query = {};
    
    // Filter by status if provided
    if (req.query.status) {
      query.status = req.query.status;
    }
    
    // Filter by maintenance type if provided
    if (req.query.maintenanceType) {
      query.maintenanceType = req.query.maintenanceType;
    }

    // Role-based filtering
    if (req.user.role === 'Driver') {
      // Get the driver's assigned vehicle
      const driver = await User.findById(req.user.id).populate('assignedVehicle');
      if (driver.assignedVehicle) {
        query.vehicle = driver.assignedVehicle._id;
      } else {
        return res.status(200).json({
          success: true,
          count: 0,
          data: []
        });
      }
    } else if (req.user.role === 'Technician') {
      query.assignedTechnician = req.user.id;
    }
    
    // Execute query with pagination
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 10;
    const startIndex = (page - 1) * limit;
    
    const total = await Maintenance.countDocuments(query);
    
    const maintenance = await Maintenance.find(query)
      .populate({
        path: 'vehicle',
        select: 'brand model licensePlate status'
      })
      .populate({
        path: 'reportedBy',
        select: 'fullName email role'
      })
      .populate({
        path: 'assignedTechnician',
        select: 'fullName email'
      })
      .skip(startIndex)
      .limit(limit)
      .sort('-createdAt');
    
    res.status(200).json({
      success: true,
      count: total,
      data: maintenance
    });
  } catch (err) {
    console.error('Error in getMaintenanceRecords:', err);
    res.status(500).json({
      success: false,
      message: 'Server Error'
    });
  }
};

// @desc    Get single maintenance record
// @route   GET /api/maintenance/:id
// @access  Private
exports.getMaintenanceRecord = async (req, res) => {
  try {
    const maintenance = await Maintenance.findById(req.params.id)
      .populate({
        path: 'vehicle',
        select: 'brand model licensePlate status'
      })
      .populate({
        path: 'reportedBy',
        select: 'fullName email role'
      })
      .populate({
        path: 'assignedTechnician',
        select: 'fullName email'
      });
    
    if (!maintenance) {
      return res.status(404).json({
        success: false,
        message: 'Maintenance record not found'
      });
    }
    
    // Check if user has permissions to view this record
    if (req.user.role === 'Technician' && 
        maintenance.assignedTechnician && 
        maintenance.assignedTechnician._id.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to view this maintenance record'
      });
    }
    
    res.status(200).json({
      success: true,
      data: maintenance
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: 'Server Error'
    });
  }
};

// @desc    Create maintenance record
// @route   POST /api/maintenance
// @access  Private
exports.createMaintenanceRecord = async (req, res) => {
  try {
    req.body.reportedBy = req.user.id;
    
    // Check if vehicle exists
    const vehicle = await Vehicle.findById(req.body.vehicle);
    
    if (!vehicle) {
      return res.status(404).json({
        success: false,
        message: 'Vehicle not found'
      });
    }
    
    // If technician is specified, verify technician exists
    if (req.body.assignedTechnician) {
      const technician = await User.findById(req.body.assignedTechnician);
      
      if (!technician || technician.role !== 'Technician') {
        return res.status(400).json({
          success: false,
          message: 'Invalid technician assignment, must be a user with Technician role'
        });
      }
    }
    
    // If scheduled maintenance is created, update vehicle status
    if (req.body.maintenanceType === 'Scheduled') {
      await Vehicle.findByIdAndUpdate(req.body.vehicle, {
        status: 'Under Maintenance'
      });
    }
    
    const maintenance = await Maintenance.create(req.body);
    
    // Get populated result to return
    const populatedMaintenance = await Maintenance.findById(maintenance._id)
      .populate({
        path: 'vehicle',
        select: 'brand model licensePlate status'
      })
      .populate({
        path: 'reportedBy',
        select: 'fullName email role'
      })
      .populate({
        path: 'assignedTechnician',
        select: 'fullName email'
      });
    
    res.status(201).json({
      success: true,
      data: populatedMaintenance
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: 'Server Error'
    });
  }
};

// @desc    Update maintenance record
// @route   PUT /api/maintenance/:id
// @access  Private
exports.updateMaintenanceRecord = async (req, res) => {
  try {
    let maintenance = await Maintenance.findById(req.params.id);
    
    if (!maintenance) {
      return res.status(404).json({
        success: false,
        message: 'Maintenance record not found'
      });
    }
    
    // Check if user has permissions to update this record
    if (req.user.role === 'Driver') {
      return res.status(403).json({
        success: false,
        message: 'Drivers are not authorized to update maintenance records'
      });
    }
    
    if (req.user.role === 'Technician' && 
        maintenance.assignedTechnician && 
        maintenance.assignedTechnician.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to update this maintenance record'
      });
    }
    
    // If status is being updated to Completed
    if (req.body.status === 'Completed' && maintenance.status !== 'Completed') {
      req.body.completionDate = new Date();
      
      // Update vehicle status back to In Service if previously under maintenance
      const vehicle = await Vehicle.findById(maintenance.vehicle);
      if (vehicle && vehicle.status === 'Under Maintenance') {
        await Vehicle.findByIdAndUpdate(maintenance.vehicle, {
          status: 'In Service'
        });
      }
    }
    
    maintenance = await Maintenance.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true
    })
      .populate({
        path: 'vehicle',
        select: 'brand model licensePlate status'
      })
      .populate({
        path: 'reportedBy',
        select: 'fullName email role'
      })
      .populate({
        path: 'assignedTechnician',
        select: 'fullName email'
      });
    
    res.status(200).json({
      success: true,
      data: maintenance
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: 'Server Error'
    });
  }
};

// @desc    Delete maintenance record
// @route   DELETE /api/maintenance/:id
// @access  Private/FleetManager
exports.deleteMaintenanceRecord = async (req, res) => {
  try {
    const maintenance = await Maintenance.findById(req.params.id);
    
    if (!maintenance) {
      return res.status(404).json({
        success: false,
        message: 'Maintenance record not found'
      });
    }
    
    // Only Fleet Manager can delete records
    if (req.user.role !== 'Fleet Manager') {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to delete maintenance records'
      });
    }
    
    await Maintenance.findByIdAndDelete(req.params.id);
    
    res.status(200).json({
      success: true,
      data: {}
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: 'Server Error'
    });
  }
}; 