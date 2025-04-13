const FuelLog = require('../models/FuelLog');
const Vehicle = require('../models/Vehicle');

// @desc    Get all fuel logs
// @route   GET /api/fuel
// @access  Private
exports.getFuelLogs = async (req, res) => {
  try {
    let query;
    
    // Filter by vehicle if provided
    if (req.query.vehicle) {
      query = FuelLog.find({ vehicle: req.query.vehicle });
    } else {
      query = FuelLog.find();
    }
    
    // Filter for driver - only show fuel logs logged by them
    if (req.user.role === 'Driver') {
      query = query.find({ driver: req.user.id });
    }
    
    // Execute query
    const fuelLogs = await query
      .populate({
        path: 'vehicle',
        select: 'brand model licensePlate'
      })
      .populate({
        path: 'driver',
        select: 'fullName email'
      });
    
    res.status(200).json({
      success: true,
      count: fuelLogs.length,
      data: fuelLogs
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: 'Server Error'
    });
  }
};

// @desc    Get single fuel log
// @route   GET /api/fuel/:id
// @access  Private
exports.getFuelLog = async (req, res) => {
  try {
    const fuelLog = await FuelLog.findById(req.params.id)
      .populate({
        path: 'vehicle',
        select: 'brand model licensePlate'
      })
      .populate({
        path: 'driver',
        select: 'fullName email'
      });
    
    if (!fuelLog) {
      return res.status(404).json({
        success: false,
        message: 'Fuel log not found'
      });
    }
    
    // Check if user has permissions to view this log
    if (req.user.role === 'Driver' && fuelLog.driver._id.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to view this fuel log'
      });
    }
    
    res.status(200).json({
      success: true,
      data: fuelLog
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: 'Server Error'
    });
  }
};

// @desc    Create fuel log
// @route   POST /api/fuel
// @access  Private/Driver
exports.createFuelLog = async (req, res) => {
  try {
    // Only Drivers can create fuel logs
    if (req.user.role !== 'Driver') {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to create fuel logs'
      });
    }
    
    req.body.driver = req.user.id;
    
    // Check if vehicle exists
    const vehicle = await Vehicle.findById(req.body.vehicle);
    
    if (!vehicle) {
      return res.status(404).json({
        success: false,
        message: 'Vehicle not found'
      });
    }
    
    // Check if driver is assigned to this vehicle
    if (vehicle.assignedDriver && vehicle.assignedDriver.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'You can only log fuel for vehicles assigned to you'
      });
    }
    
    const fuelLog = await FuelLog.create(req.body);
    
    // Get populated result to return
    const populatedFuelLog = await FuelLog.findById(fuelLog._id)
      .populate({
        path: 'vehicle',
        select: 'brand model licensePlate'
      })
      .populate({
        path: 'driver',
        select: 'fullName email'
      });
    
    res.status(201).json({
      success: true,
      data: populatedFuelLog
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: 'Server Error'
    });
  }
};

// @desc    Update fuel log
// @route   PUT /api/fuel/:id
// @access  Private/Driver and FleetManager
exports.updateFuelLog = async (req, res) => {
  try {
    let fuelLog = await FuelLog.findById(req.params.id);
    
    if (!fuelLog) {
      return res.status(404).json({
        success: false,
        message: 'Fuel log not found'
      });
    }
    
    // Check if user has permissions to update this log
    if (req.user.role === 'Driver' && fuelLog.driver.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to update this fuel log'
      });
    }
    
    // Only Fleet Manager and the driver who created can update
    if (req.user.role !== 'Fleet Manager' && fuelLog.driver.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to update this fuel log'
      });
    }
    
    // Don't allow driver to be changed
    if (req.body.driver && req.body.driver !== fuelLog.driver.toString()) {
      return res.status(400).json({
        success: false,
        message: 'Cannot change the driver of a fuel log'
      });
    }
    
    fuelLog = await FuelLog.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true
    })
      .populate({
        path: 'vehicle',
        select: 'brand model licensePlate'
      })
      .populate({
        path: 'driver',
        select: 'fullName email'
      });
    
    res.status(200).json({
      success: true,
      data: fuelLog
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: 'Server Error'
    });
  }
};

// @desc    Delete fuel log
// @route   DELETE /api/fuel/:id
// @access  Private/FleetManager
exports.deleteFuelLog = async (req, res) => {
  try {
    const fuelLog = await FuelLog.findById(req.params.id);
    
    if (!fuelLog) {
      return res.status(404).json({
        success: false,
        message: 'Fuel log not found'
      });
    }
    
    // Only Fleet Manager can delete records
    if (req.user.role !== 'Fleet Manager') {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to delete fuel logs'
      });
    }
    
    await fuelLog.deleteOne();
    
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