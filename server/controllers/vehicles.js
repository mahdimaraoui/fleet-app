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
    
    // Add search functionality
    if (req.query.search) {
      const searchTerm = req.query.search;
      query.$or = [
        { licensePlate: { $regex: searchTerm, $options: 'i' } },
        { brand: { $regex: searchTerm, $options: 'i' } },
        { model: { $regex: searchTerm, $options: 'i' } }
      ];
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
    // 1. Check if vehicle with same license plate exists (regardless of brand/model)
    const normalizedPlate = req.body.licensePlate.trim().toUpperCase();
    const normalizedBrand = req.body.brand.trim();
    const normalizedModel = req.body.model.trim();
    
    const existingVehicle = await Vehicle.findOne({ 
      licensePlate: normalizedPlate
    });
    
    if (existingVehicle) {
      return res.status(400).json({
        success: false,
        message: `Vehicle with license plate "${normalizedPlate}" already exists`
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
      status: req.body.status || 'Available',
      fuelType: req.body.fuelType,
      onboardEquipment,
      vehiclePicture
    };

    // Handle mileage field
    if ('mileage' in req.body) {
      const mileage = parseInt(req.body.mileage);
      if (!isNaN(mileage) && mileage >= 0) {
        vehicleData.mileage = mileage;
      } else if (req.body.mileage === '' || req.body.mileage === null) {
        vehicleData.mileage = 0;
      }
    }

    // Check if driver is assigned
    if (req.body.assignedDriver) {
      // Check if driver exists and is valid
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

      // Check if driver is already assigned to another vehicle
      const existingAssignment = await Vehicle.findOne({ 
        assignedDriver: req.body.assignedDriver,
        _id: { $ne: req.params.id } // Exclude current vehicle when updating
      });

      if (existingAssignment) {
        return res.status(400).json({
          success: false,
          message: 'This driver is already assigned to another vehicle'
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
    console.log('Update vehicle request received for ID:', req.params.id);
    console.log('Request body:', req.body);
    console.log('Request file:', req.file);
    
    // 1. Find existing vehicle
    const vehicle = await Vehicle.findById(req.params.id);
    if (!vehicle) {
      return res.status(404).json({
        success: false,
        message: 'Vehicle not found'
      });
    }

    // 2. Validate required fields if they are being updated
    const updateData = {};
    const requiredFields = ['brand', 'model', 'licensePlate', 'year', 'fuelType'];
    
    for (const field of requiredFields) {
      if (req.body[field]) {
        updateData[field] = req.body[field];
      }
    }

    // Handle mileage update
    if ('mileage' in req.body) {
      const mileage = parseInt(req.body.mileage);
      if (!isNaN(mileage) && mileage >= 0) {
        updateData.mileage = mileage;
      } else if (req.body.mileage === '' || req.body.mileage === null) {
        updateData.mileage = 0;
      }
    }

    // Handle assignedDriver - check if the field exists in the form data
    if ('assignedDriver' in req.body) {
      // If assignedDriver is empty string or null, remove the driver assignment
      if (!req.body.assignedDriver || req.body.assignedDriver === 'null' || req.body.assignedDriver === '') {
        updateData.assignedDriver = null;
      } else {
        // Check if driver exists and is valid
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

        // Check if driver is already assigned to another vehicle
        const existingAssignment = await Vehicle.findOne({ 
          assignedDriver: req.body.assignedDriver,
          _id: { $ne: req.params.id }
        });

        if (existingAssignment) {
          return res.status(400).json({
            success: false,
            message: 'This driver is already assigned to another vehicle'
          });
        }
        updateData.assignedDriver = req.body.assignedDriver;
      }
    }

    // 3. Check for duplicate vehicle with same license plate
    if (req.body.licensePlate) {
      const normalizedPlate = req.body.licensePlate.trim().toUpperCase();
      const normalizedBrand = req.body.brand ? req.body.brand.trim() : vehicle.brand;
      const normalizedModel = req.body.model ? req.body.model.trim() : vehicle.model;
      
      const existingVehicle = await Vehicle.findOne({
        licensePlate: normalizedPlate,
        _id: { $ne: req.params.id }
      });

      if (existingVehicle) {
        return res.status(400).json({
          success: false,
          message: `Vehicle with license plate "${normalizedPlate}" already exists`
        });
      }
      
      if (req.body.licensePlate) {
        updateData.licensePlate = normalizedPlate;
      }
      if (req.body.brand) {
        updateData.brand = normalizedBrand;
      }
      if (req.body.model) {
        updateData.model = normalizedModel;
      }
    } else if (req.body.brand || req.body.model) {
      // Only update brand and model if provided
      if (req.body.brand) {
        updateData.brand = req.body.brand.trim();
      }
      if (req.body.model) {
        updateData.model = req.body.model.trim();
      }
    }

    // 4. Handle status update
    if (req.body.status) {
      const validStatuses = ['Available', 'Under Maintenance', 'Out of Service'];
      if (!validStatuses.includes(req.body.status)) {
        return res.status(400).json({
          success: false,
          message: `Invalid status. Must be one of: ${validStatuses.join(', ')}`
        });
      }
      updateData.status = req.body.status;
    }

    // 5. Handle file upload if present
    if (req.file) {
      console.log('Vehicle picture file uploaded:', req.file);
      updateData.vehiclePicture = req.file.filename;
    }
    
    // 6. Handle onboard equipment
    if (req.body.onboardEquipment) {
      let equipment = [];
      if (Array.isArray(req.body.onboardEquipment)) {
        equipment = req.body.onboardEquipment;
      } else if (req.body['onboardEquipment[]']) {
        equipment = Array.isArray(req.body['onboardEquipment[]']) 
          ? req.body['onboardEquipment[]'] 
          : [req.body['onboardEquipment[]']];
      } else {
        equipment = [req.body.onboardEquipment];
      }
      updateData.onboardEquipment = equipment;
    }

    console.log('Final update data:', updateData);

    // 7. Update the vehicle
    const updatedVehicle = await Vehicle.findByIdAndUpdate(
      req.params.id,
      { $set: updateData },
      { new: true, runValidators: true }
    ).populate('assignedDriver', 'fullName email phone');

    console.log('Vehicle updated successfully');
    
    res.status(200).json({
      success: true,
      data: updatedVehicle
    });

  } catch (error) {
    console.error('Error updating vehicle:', error);
    res.status(500).json({
      success: false,
      message: 'Error updating vehicle',
      error: error.message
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
    // Get all drivers with more details
    const drivers = await User.find({ role: 'Driver' })
      .select('fullName email phone profilePicture');
    
    // Get all vehicles with assigned drivers
    const vehicles = await Vehicle.find({ assignedDriver: { $ne: null } })
      .select('assignedDriver brand model licensePlate')
      .populate('assignedDriver', '_id');
    
    // Create a map of assigned drivers with their vehicle details
    const assignedDriversMap = new Map();
    vehicles.forEach(vehicle => {
      if (vehicle.assignedDriver) {
        assignedDriversMap.set(vehicle.assignedDriver._id.toString(), {
          vehicleInfo: `${vehicle.brand} ${vehicle.model} (${vehicle.licensePlate})`
        });
      }
    });
    
    // Add assignment status and vehicle info to each driver
    const driversWithStatus = drivers.map(driver => {
      const driverObj = driver.toObject();
      const assignedVehicle = assignedDriversMap.get(driver._id.toString());
      
      return {
        ...driverObj,
        isAssigned: !!assignedVehicle,
        assignedVehicleInfo: assignedVehicle ? assignedVehicle.vehicleInfo : null
      };
    });
    
    return res.json({
      success: true,
      data: driversWithStatus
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
      .select('brand model licensePlate year status mileage lastMaintenance fuelType');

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
