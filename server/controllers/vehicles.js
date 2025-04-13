const Vehicle = require('../models/Vehicle');
const User = require('../models/User');
const upload = require('../middleware/upload');
const mongoose = require('mongoose');

// @desc    Get all vehicles with pagination and filtering
// @route   GET /api/vehicles
// @access  Private/FleetManager
exports.getVehicles = async (req, res) => {
  try {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 10;
    const startIndex = (page - 1) * limit;

    let query = {};

    // Add filters if they exist in query params
    if (req.query.status) {
      query.status = req.query.status;
    }
    if (req.query.fuelType) {
      query.fuelType = req.query.fuelType;
    }

    const total = await Vehicle.countDocuments(query);
    const vehicles = await Vehicle.find(query)
      .populate('assignedDriver', 'fullName email')
      .skip(startIndex)
      .limit(limit)
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: vehicles.length,
      total,
      pagination: {
        current: page,
        pages: Math.ceil(total / limit)
      },
      data: vehicles
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: 'Server Error'
    });
  }
};

// @desc    Get single vehicle
// @route   GET /api/vehicles/:id
// @access  Private/FleetManager
exports.getVehicle = async (req, res) => {
  try {
    const vehicle = await Vehicle.findById(req.params.id)
      .populate('assignedDriver', 'fullName email phone');

    if (!vehicle) {
      return res.status(404).json({
        success: false,
        message: 'Vehicle not found'
      });
    }

    res.status(200).json({
      success: true,
      data: vehicle
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: 'Server Error'
    });
  }
};

// @desc    Create vehicle
// @route   POST /api/vehicles
// @access  Private/FleetManager
exports.createVehicle = async (req, res) => {
  try {
    // 1. Check if license plate exists
    const normalizedPlate = req.body.licensePlate.trim().toUpperCase();
    const existingVehicle = await Vehicle.findOne({ licensePlate: normalizedPlate });
    
    if (existingVehicle) {
      return res.status(400).json({
        success: false,
        message: `Vehicle with license plate ${normalizedPlate} already exists`
      });
    }

    // 2. Validate required fields
    const requiredFields = ['brand', 'model', 'licensePlate', 'year', 'fuelType'];
    const missingFields = requiredFields.filter(field => !req.body[field]);
    
    if (missingFields.length > 0) {
      return res.status(400).json({
        success: false,
        message: `Missing required fields: ${missingFields.join(', ')}`
      });
    }

    // 3. Parse and validate year
    const year = parseInt(req.body.year);
    if (isNaN(year) || year < 1900 || year > new Date().getFullYear()) {
      return res.status(400).json({
        success: false,
        message: `Invalid year: must be between 1900 and ${new Date().getFullYear()}`
      });
    }

    // 4. Handle onboard equipment
    let onboardEquipment = [];
    if (req.body.onboardEquipment) {
      onboardEquipment = Array.isArray(req.body.onboardEquipment) 
        ? req.body.onboardEquipment 
        : [req.body.onboardEquipment];
    }

    // 5. Handle vehicle picture
    let vehiclePicture = 'default-vehicle.png';
    if (req.file) {
      vehiclePicture = req.file.filename;
    }

    // 6. Prepare vehicle data
    const vehicleData = {
      brand: req.body.brand.trim(),
      model: req.body.model.trim(),
      licensePlate: normalizedPlate,
      year,
      status: req.body.status || 'In Service',
      fuelType: req.body.fuelType,
      onboardEquipment,
      vehiclePicture
    };

    // Only add assignedDriver if it's provided and not empty
    if (req.body.assignedDriver && req.body.assignedDriver.trim() !== '') {
      const driver = await User.findById(req.body.assignedDriver);
      if (!driver) {
        return res.status(400).json({
          success: false,
          message: 'Assigned driver not found'
        });
      }
      if (driver.role !== 'Driver') {
        return res.status(400).json({
          success: false,
          message: 'Assigned user is not a driver'
        });
      }
      vehicleData.assignedDriver = req.body.assignedDriver;
    }

    // 7. Create and save the vehicle
    const vehicle = new Vehicle(vehicleData);
    await vehicle.save();

    res.status(201).json({
      success: true,
      message: 'Vehicle created successfully',
      data: vehicle
    });
  } catch (error) {
    console.error('Error in createVehicle:', error);
    res.status(500).json({
      success: false,
      message: 'Error creating vehicle'
    });
  }
};

// @desc    Update vehicle
// @route   PUT /api/vehicles/:id
// @access  Private/FleetManager
exports.updateVehicle = async (req, res) => {
  try {
    console.log('Update Vehicle Request:', {
      vehicleId: req.params.id,
      body: req.body
    });

    // 1. Check if vehicle exists
    const vehicle = await Vehicle.findById(req.params.id);
    if (!vehicle) {
      return res.status(404).json({
        success: false,
        message: 'Vehicle not found'
      });
    }

    // 2. Create update data object
    const updateData = { ...req.body };

    // 3. Handle license plate if provided
    if (updateData.licensePlate) {
      const normalizedPlate = updateData.licensePlate.trim().toUpperCase();
      const existingVehicle = await Vehicle.findOne({
        licensePlate: normalizedPlate,
        _id: { $ne: req.params.id }
      });
      
      if (existingVehicle) {
        return res.status(400).json({
          success: false,
          message: `Vehicle with license plate ${normalizedPlate} already exists`
        });
      }
      updateData.licensePlate = normalizedPlate;
    }

    // 4. Handle driver assignment
    if (updateData.hasOwnProperty('assignedDriver')) {
      if (updateData.assignedDriver && updateData.assignedDriver.trim() !== '') {
        const driver = await User.findById(updateData.assignedDriver);
        if (!driver || driver.role !== 'Driver') {
          return res.status(400).json({
            success: false,
            message: 'Invalid driver assignment'
          });
        }
      } else {
        updateData.assignedDriver = null;
      }
    }

    // 5. Handle file upload
    if (req.file) {
      updateData.vehiclePicture = req.file.filename;
    }

    // 6. Update the vehicle
    const updatedVehicle = await Vehicle.findByIdAndUpdate(
      req.params.id,
      updateData,
      {
        new: true,
        runValidators: true
      }
    ).populate('assignedDriver', 'fullName email phone');

    if (!updatedVehicle) {
      return res.status(404).json({
        success: false,
        message: 'Vehicle not found after update'
      });
    }

    res.json({
      success: true,
      message: 'Vehicle updated successfully',
      data: updatedVehicle
    });

  } catch (error) {
    console.error('Error in updateVehicle:', {
      message: error.message,
      stack: error.stack,
      name: error.name,
      code: error.code
    });

    // Handle validation errors
    if (error.name === 'ValidationError') {
      return res.status(400).json({
        success: false,
        message: 'Validation Error',
        errors: Object.values(error.errors).map(err => err.message)
      });
    }

    // Handle invalid ID format
    if (error.name === 'CastError') {
      return res.status(400).json({
        success: false,
        message: 'Invalid ID format'
      });
    }

    // Handle duplicate key errors
    if (error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: 'Duplicate field value entered'
      });
    }

    res.status(500).json({
      success: false,
      message: 'Error updating vehicle',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

// @desc    Delete vehicle
// @route   DELETE /api/vehicles/:id
// @access  Private/FleetManager
exports.deleteVehicle = async (req, res) => {
  try {
    const vehicle = await Vehicle.findById(req.params.id);

    if (!vehicle) {
      return res.status(404).json({
        success: false,
        message: 'Vehicle not found'
      });
    }

    await vehicle.deleteOne();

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

// @desc    Get all drivers
// @route   GET /api/vehicles/drivers/list
// @access  Private/FleetManager
exports.getDrivers = async (req, res) => {
  try {
    // Get all drivers
    const drivers = await User.find({ role: 'Driver' }).select('fullName email phone');
    
    // If assignment status is requested, check which drivers are assigned
    if (req.query.includeAssignmentStatus) {
      // Get all vehicles with assigned drivers
      const vehicles = await Vehicle.find({ assignedDriver: { $ne: null } })
        .select('assignedDriver');
      
      // Create a set of assigned driver IDs
      const assignedDriverIds = new Set(vehicles.map(v => v.assignedDriver.toString()));
      
      // Add assignment status to each driver
      const driversWithStatus = drivers.map(driver => ({
        ...driver.toObject(),
        isAssigned: assignedDriverIds.has(driver._id.toString())
      }));
      
      return res.json({
        success: true,
        data: driversWithStatus
      });
    }
    
    // Return drivers without assignment status
    return res.json({
      success: true,
      data: drivers
    });
  } catch (error) {
    console.error('Error in getDrivers:', error);
    return res.status(500).json({
      success: false,
      message: 'Error fetching drivers list'
    });
  }
};

// @desc    Upload vehicle image or registration document
// @route   PUT /api/vehicles/:id/photo
// @access  Private/FleetManager
exports.uploadVehicleImage = async (req, res) => {
  const uploadSingle = upload.single('vehicleImage');
  
  uploadSingle(req, res, async (err) => {
    if (err) {
      return res.status(400).json({
        success: false,
        message: err.message
      });
    }
    
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'Please upload a file'
      });
    }
    
    try {
      const vehicle = await Vehicle.findByIdAndUpdate(
        req.params.id,
        { vehicleImage: req.file.filename },
        { new: true }
      ).populate({
        path: 'assignedDriver',
        select: 'fullName email phone profilePicture'
      });
      
      if (!vehicle) {
        return res.status(404).json({
          success: false,
          message: 'Vehicle not found'
        });
      }
      
      res.status(200).json({
        success: true,
        data: vehicle
      });
    } catch (err) {
      res.status(500).json({
        success: false,
        message: 'Server Error'
      });
    }
  });
};

// @desc    Upload vehicle registration document
// @route   PUT /api/vehicles/:id/document
// @access  Private/FleetManager
exports.uploadRegistrationDocument = async (req, res) => {
  const uploadSingle = upload.single('registrationDocument');
  
  uploadSingle(req, res, async (err) => {
    if (err) {
      return res.status(400).json({
        success: false,
        message: err.message
      });
    }
    
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'Please upload a file'
      });
    }
    
    try {
      const vehicle = await Vehicle.findByIdAndUpdate(
        req.params.id,
        { registrationDocument: req.file.filename },
        { new: true }
      ).populate({
        path: 'assignedDriver',
        select: 'fullName email phone profilePicture'
      });
      
      if (!vehicle) {
        return res.status(404).json({
          success: false,
          message: 'Vehicle not found'
        });
      }
      
      res.status(200).json({
        success: true,
        data: vehicle
      });
    } catch (err) {
      res.status(500).json({
        success: false,
        message: 'Server Error'
      });
    }
  });
};

// @desc    Get all drivers with their assignment status
// @route   GET /api/vehicles/available-drivers
// @access  Private/FleetManager
exports.getAvailableDrivers = async (req, res) => {
  try {
    // Get all drivers
    const drivers = await User.find({ role: 'Driver' }).select('fullName email phone');
    
    // Get all vehicles with assigned drivers
    const vehicles = await Vehicle.find({ assignedDriver: { $ne: null } })
      .select('assignedDriver')
      .populate('assignedDriver', 'fullName');

    // Create a map of assigned drivers
    const assignedDrivers = new Set(vehicles.map(v => v.assignedDriver?._id.toString()));

    // Add assignment status to each driver
    const driversWithStatus = drivers.map(driver => ({
      _id: driver._id,
      fullName: driver.fullName,
      email: driver.email,
      phone: driver.phone,
      isAssigned: assignedDrivers.has(driver._id.toString())
    }));

    res.status(200).json({
      success: true,
      data: driversWithStatus
    });
  } catch (err) {
    console.error('Error fetching available drivers:', err);
    res.status(500).json({
      success: false,
      message: 'Error fetching available drivers',
      error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
};

// @desc    Get driver's assigned vehicle
// @route   GET /api/vehicles/assigned
// @access  Private/Driver
exports.getAssignedVehicle = async (req, res) => {
  try {
    const vehicle = await Vehicle.findOne({ assignedDriver: req.user.id })
      .select('brand model licensePlate year status mileage lastMaintenance');

    if (!vehicle) {
      return res.status(404).json({
        success: false,
        message: 'No vehicle assigned'
      });
    }

    res.status(200).json({
      success: true,
      data: vehicle
    });
  } catch (err) {
    console.error('Error fetching assigned vehicle:', err);
    res.status(500).json({
      success: false,
      message: 'Error fetching assigned vehicle'
    });
  }
}; 