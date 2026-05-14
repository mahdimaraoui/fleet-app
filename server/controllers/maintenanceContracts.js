const asyncHandler = require('../middleware/async');
const ErrorResponse = require('../utils/errorResponse');
const MaintenanceContract = require('../models/MaintenanceContract');
const Vehicle = require('../models/Vehicle');
const User = require('../models/User');
const { uploadFiles } = require('../middleware/upload');
const fs = require('fs').promises;
const path = require('path');
const Incident = require('../models/Incident');
const MaintenanceSchedule = require('../models/MaintenanceSchedule');

// @desc    Get all maintenance contracts
// @route   GET /api/maintenance-contracts
// @access  Private (Admin, Fleet Manager, Technician)
exports.getMaintenanceContracts = asyncHandler(async (req, res, next) => {
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 10;
  const startIndex = (page - 1) * limit;

  const query = {};
  
  // Add filters if provided
  if (req.query.status) query.status = req.query.status;
  if (req.query.vehicleId) query.vehicle = req.query.vehicleId;
  if (req.query.technicianId) query.technician = req.query.technicianId;
  if (req.query.type) query.type = req.query.type;
  
  // Add search functionality
  if (req.query.search) {
    const searchTerm = req.query.search;
    query.$or = [
      { description: { $regex: searchTerm, $options: 'i' } }
    ];
    
    // We need to handle vehicle search separately since we can't directly search populated fields
    if (req.query.search) {
      // First find vehicles matching the search term
      const vehicles = await Vehicle.find({
        $or: [
          { licensePlate: { $regex: searchTerm, $options: 'i' } },
          { brand: { $regex: searchTerm, $options: 'i' } },
          { model: { $regex: searchTerm, $options: 'i' } }
        ]
      }).select('_id');
      
      // If we found matching vehicles, add them to the query
      if (vehicles.length > 0) {
        const vehicleIds = vehicles.map(v => v._id);
        query.$or.push({ vehicle: { $in: vehicleIds } });
      }
    }
  }

  console.log('Maintenance contracts query:', query);

  const contracts = await MaintenanceContract.find(query)
    .populate('vehicle', 'brand model licensePlate')
    .populate('technician', 'fullName')
    .skip(startIndex)
    .limit(limit)
    .sort('-createdAt');

  const total = await MaintenanceContract.countDocuments(query);

  res.status(200).json({
    success: true,
    count: contracts.length,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit)
    },
    data: contracts
  });
});

// @desc    Get single maintenance contract
// @route   GET /api/maintenance-contracts/:id
// @access  Private (Admin, Fleet Manager, Technician)
exports.getMaintenanceContract = asyncHandler(async (req, res, next) => {
  const contract = await MaintenanceContract.findById(req.params.id)
    .populate('vehicle')
    .populate('technician', 'fullName email')
    .populate('workLogs.technician', 'fullName');

  if (!contract) {
    return res.status(404).json({
      success: false,
      error: 'Maintenance contract not found'
    });
  }

  // Transform attachment URLs to include full path
  if (contract.attachments && contract.attachments.length > 0) {
    contract.attachments = contract.attachments.map(attachment => ({
      ...attachment.toObject(),
      url: `${process.env.API_URL}/uploads/${attachment.filename}`
    }));
  }

  res.json({
    success: true,
    data: contract
  });
});

// @desc    Create new maintenance contract
// @route   POST /api/maintenance-contracts
// @access  Private (Admin, Fleet Manager)
exports.createMaintenanceContract = async (req, res) => {
  try {
    // Check if we have the formData field
    if (!req.body.formData) {
      return res.status(400).json({
        success: false,
        message: 'No maintenance data provided'
      });
    }

    // Parse the maintenance data
    let maintenanceData;
    try {
      maintenanceData = JSON.parse(req.body.formData);
      console.log("Parsed maintenance contract data:", maintenanceData);
    } catch (error) {
      console.error('Error parsing maintenance data:', error);
      return res.status(400).json({
        success: false,
        message: 'Invalid maintenance data format',
        error: error.message
      });
    }

    // Create the maintenance contract
    const maintenanceContract = new MaintenanceContract({
      ...maintenanceData,
      status: maintenanceData.status || 'pending'
    });

    // Make sure maintenanceScheduleId is set if provided
    if (maintenanceData.maintenanceScheduleId) {
      console.log(`Setting maintenanceScheduleId: ${maintenanceData.maintenanceScheduleId}`);
      maintenanceContract.maintenanceScheduleId = maintenanceData.maintenanceScheduleId;
    }

    // Handle file attachments if any
    if (req.files && req.files.length > 0) {
      const attachments = req.files.map(file => ({
        name: file.originalname,
        url: `/uploads/${file.filename}`,
        mimeType: file.mimetype,
        size: file.size,
        filename: file.filename,
        path: file.path,
        uploadedBy: req.user._id
      }));
      maintenanceContract.attachments = attachments;
    }

    // Save the contract
    await maintenanceContract.save();

    // If there's an incident ID, update its status
    if (maintenanceData.incidentId) {
      const incident = await Incident.findById(maintenanceData.incidentId);
      if (incident) {
        incident.status = 'resolved';
        incident.maintenanceContract = maintenanceContract._id;
        incident.resolvedAt = new Date();
        incident.resolvedBy = req.user._id;
        await incident.save();
      }
    }

    // If there's a maintenance schedule ID, update it to link to this contract
    if (maintenanceData.maintenanceScheduleId) {
      console.log(`Linking contract to maintenance schedule: ${maintenanceData.maintenanceScheduleId}`);
      try {
        const schedule = await MaintenanceSchedule.findById(maintenanceData.maintenanceScheduleId);
        if (schedule) {
          console.log(`Found schedule ${schedule._id}, linking to contract ${maintenanceContract._id}`);
          schedule.pendingContract = maintenanceContract._id;
          await schedule.save();
          
          // Also update the contract to store the schedule ID
          maintenanceContract.maintenanceScheduleId = schedule._id;
          await maintenanceContract.save();
          
          console.log(`Successfully linked maintenance schedule with contract`);
        } else {
          console.warn(`Schedule with ID ${maintenanceData.maintenanceScheduleId} not found for linking`);
        }
      } catch (scheduleError) {
        console.error("Error linking maintenance schedule to contract:", scheduleError);
        // Don't fail the main operation
      }
    } else {
      // If no maintenanceScheduleId was provided, try to find a matching schedule
      try {
        // Look for a schedule that matches this task and vehicle
        const vehicle = maintenanceData.vehicle;
        const description = maintenanceData.description || '';
        
        if (vehicle && description) {
          // Extract potential task name from first line of description
          const taskName = description.split('\n')[0].trim();
          
          console.log(`No maintenanceScheduleId provided. Searching for matching schedule:`);
          console.log(`  Vehicle: ${vehicle}, Task: ${taskName}`);
          
          // Try to find a matching schedule
          const matchingSchedule = await MaintenanceSchedule.findOne({
            vehicle: vehicle,
            taskName: { $regex: new RegExp(taskName, 'i') }
          });
          
          if (matchingSchedule) {
            console.log(`Found matching schedule: ${matchingSchedule._id} for task "${taskName}"`);
            
            // Link the contract to the schedule
            matchingSchedule.pendingContract = maintenanceContract._id;
            await matchingSchedule.save();
            
            // Update the contract with the schedule ID
            maintenanceContract.maintenanceScheduleId = matchingSchedule._id;
            await maintenanceContract.save();
            
            console.log(`Successfully linked to found schedule: ${matchingSchedule._id}`);
          } else {
            console.log(`No matching schedule found for task "${taskName}" on vehicle ${vehicle}`);
          }
        }
      } catch (scheduleSearchError) {
        console.error("Error searching for matching schedule:", scheduleSearchError);
        // Don't fail the main operation
      }
    }

    // Update vehicle status
    const vehicle = await Vehicle.findById(maintenanceData.vehicle);
    if (vehicle) {
      vehicle.status = 'Under Maintenance';
      await vehicle.save();
    }

    // Return the populated maintenance contract
    const populatedContract = await MaintenanceContract.findById(maintenanceContract._id)
      .populate('vehicle', 'brand model licensePlate')
      .populate('technician', 'fullName');

    res.status(201).json({
      success: true,
      data: populatedContract
    });
  } catch (error) {
    console.error('Error creating maintenance contract:', error);
    res.status(500).json({
      success: false,
      message: 'Error creating maintenance contract',
      error: error.message
    });
  }
};

// @desc    Update maintenance contract
// @route   PUT /api/maintenance-contracts/:id
// @access  Private (Admin, Fleet Manager, Technician)
exports.updateMaintenanceContract = async (req, res) => {
  try {
    console.log('req.user at start of updateMaintenanceContract:', JSON.stringify(req.user, null, 2));
    
    const { id } = req.params;
    // Correctly extract user ID - req.user.id or req.user._id depending on your auth setup
    const userId = req.user.id || req.user._id;
    const userRole = req.user.role;

    console.log(`Extracted userId: ${userId}, role: ${userRole}`);

    const contract = await MaintenanceContract.findById(id);
    if (!contract) {
      return res.status(404).json({
        success: false,
        message: 'Maintenance contract not found'
      });
    }

    // Check permissions - cast technician ID to string for comparison
    const isAdmin = userRole === 'Admin' || userRole === 'admin';
    const isTechnician = userRole === 'Technician' && 
                        contract.technician && 
                        contract.technician.toString() === userId.toString();
    const isFleetManager = userRole === 'Fleet Manager';

    console.log(`Permission check - isAdmin: ${isAdmin}, isTechnician: ${isTechnician}, isFleetManager: ${isFleetManager}`);
    console.log(`Technician check - contract technician: ${contract.technician}, userId: ${userId}`);

    if (!isAdmin && !isTechnician && !isFleetManager) {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to update this maintenance contract'
      });
    }

    let updateFields = {};
    
    if (req.body.jsonData) {
      try {
        updateFields = JSON.parse(req.body.jsonData);
        console.log('Parsed JSON data:', updateFields);
      } catch (error) {
        console.error('Error parsing jsonData:', error);
        return res.status(400).json({
          success: false, 
          message: 'Invalid JSON data format'
        });
      }
    } else {
      // Fall back to direct form fields
      const { status, workDescription, notes, actualCost } = req.body;
      console.log(`Status received from req.body: ${status}`);
      updateFields = { status, workDescription, notes };
      if (actualCost) updateFields.actualCost = actualCost;
    }

    // Validate required fields
    if (!updateFields.workDescription) {
      return res.status(400).json({
        success: false,
        message: 'Work description is required'
      });
    }

    // Validate and fix status enum value
    if (updateFields.status) {
      console.log(`updateFields.status before validation: ${updateFields.status}`);
      
      // Convert to lowercase
      let statusValue = updateFields.status.toLowerCase();
      
      // Special case for "in-progress" to match schema's "in_progress"
      if (statusValue === 'in-progress') {
        statusValue = 'in_progress';
      }
      
      console.log(`statusValue after format correction: ${statusValue}`);
      
      // Use the corrected status values for validation
      const validStatuses = ['pending', 'in_progress', 'completed', 'cancelled'];
      
      if (!validStatuses.includes(statusValue)) { 
        console.error(`Status validation failed: '${statusValue}' not in [${validStatuses.join(', ')}]`);
        return res.status(400).json({
          success: false,
          message: `Invalid status value: '${updateFields.status}'. Must be one of: ${validStatuses.join(', ')}`
        });
      }
      updateFields.status = statusValue;
      console.log(`updateFields.status after validation: ${updateFields.status}`);
    } else {
      console.log('No status field found in updateFields for validation.');
    }

    // Create update data object
    const updateData = {
      ...updateFields
    };

    // Set completion date if status is completed
    if (updateFields.status === 'completed' && !contract.completionDate) {
      updateData.completionDate = new Date();
      
      // Validate actualCost for completed contracts
      if (!updateFields.actualCost && updateFields.actualCost !== 0) {
        return res.status(400).json({
          success: false,
          message: 'Actual cost is required for completed contracts'
        });
      }
    }

    // Handle file uploads
    if (req.files && req.files.length > 0) {
      console.log(`userId available before attachment map: ${userId}`);
      
      // Make sure userId is defined before proceeding
      if (!userId) {
        console.error('CRITICAL: userId is undefined during attachment mapping!');
        return res.status(500).json({
          success: false,
          message: 'Server error: User ID not available for file uploads'
        });
      }
      
      const newAttachments = req.files.map(file => {
        const fileUrl = file.path.replace(/\\/g, '/');
        const fileName = path.basename(fileUrl);
        const urlPath = `/uploads/${fileName}`;
        
        return {
          name: file.originalname,
          url: urlPath,
          mimeType: file.mimetype,
          size: file.size,
          uploadedBy: userId, // Now userId should be correctly defined
          uploadDate: new Date()
        };
      });
      
      updateData.attachments = [ ...(contract.attachments || []), ...newAttachments ];
    }

    console.log('Data before findByIdAndUpdate:', JSON.stringify(updateData, null, 2));
    console.log('Files received:', req.files ? req.files.length : 0);

    const updatedContract = await MaintenanceContract.findByIdAndUpdate(
      id,
      updateData,
      { new: true, runValidators: true } // runValidators is key for enum check
    ).populate('vehicle technician');

    // Check if contract is being marked as completed
    const isNewlyCompleted = updateFields.status === 'completed' && contract.status !== 'completed';

    // Update vehicle status AND properly update maintenance schedule ONLY when completed
    if (isNewlyCompleted) {
      console.log("Contract newly marked as COMPLETED. Processing maintenance schedule updates...");
      
      // Update vehicle status
      let vehicle = await Vehicle.findById(contract.vehicle);
      if (vehicle) {
        vehicle.status = 'Available';
        await vehicle.save();
        
        // Fetch updated vehicle data to get current mileage
        vehicle = await Vehicle.findById(contract.vehicle);
        console.log(`Vehicle ${vehicle._id} status set to Available, current mileage: ${vehicle.mileage}km`);
        
        // --- Update Maintenance Schedule if linked ---
        if (contract.maintenanceScheduleId) {
          try {
            console.log(`Contract has a linked maintenance schedule ID: ${contract.maintenanceScheduleId}`);
            const schedule = await MaintenanceSchedule.findById(contract.maintenanceScheduleId);
            
            if (schedule) {
              console.log(`Found maintenance schedule: ${schedule._id} (${schedule.taskName})`);
              console.log(`Current schedule status: ${schedule.status}`);
              console.log(`Current lastCompletedMileage: ${schedule.lastCompletedMileage || 0}km`);
              console.log(`Current vehicle mileage: ${vehicle.mileage}km`);
              
              // Capture previous values for logging
              const previousMileage = schedule.lastCompletedMileage;
              
              // THIS IS THE KEY PART: Update the next due mileage by setting lastCompletedMileage
              // to the current vehicle mileage when the contract is completed
              schedule.lastCompletedDate = new Date();
              schedule.lastCompletedMileage = vehicle.mileage;
              schedule.status = 'upcoming'; // Reset status to upcoming
              schedule.pendingContract = null; // Clear the pending contract link
              
              // Calculate new next due threshold for logging purposes
              const newDueKm = vehicle.mileage + schedule.interval.km;
              
              console.log(`Maintenance schedule reset details:`);
              console.log(`  Status changed: ${schedule.status} → upcoming`);
              console.log(`  Last completed mileage: ${previousMileage || 0}km → ${vehicle.mileage}km`);
              console.log(`  Next due mileage will be: ${newDueKm}km (current + ${schedule.interval.km}km)`);
              
              const savedSchedule = await schedule.save();
              console.log(`Schedule successfully reset with status: ${savedSchedule.status}`);
              console.log(`New lastCompletedMileage: ${savedSchedule.lastCompletedMileage}km`);
              console.log(`Next service due at: ${savedSchedule.lastCompletedMileage + savedSchedule.interval.km}km`);
              
              // Verify the update took effect
              const verifySchedule = await MaintenanceSchedule.findById(schedule._id);
              console.log(`Verification - Schedule status is now: ${verifySchedule.status}`);
              console.log(`Verification - Last completed mileage now: ${verifySchedule.lastCompletedMileage}km`);
            } else {
              console.warn(`❌ Maintenance schedule ${contract.maintenanceScheduleId} not found for resetting.`);
            }
          } catch (scheduleError) {
            console.error("Error resetting maintenance schedule:", scheduleError);
            // Log error but don't fail the main operation
          }
        } else {
          // If no direct link exists, DON'T try to find a matching schedule by description
          // This was causing the bug where completing one task affected others
          console.log("No maintenance schedule ID linked to this contract. No schedule updates needed.");
        }
        // --- End Update Schedule ---
      } else {
        console.warn(`Could not find vehicle ${contract.vehicle} to update status`);
      }
    } else if (updateFields.status) {
      console.log(`Contract status changed to ${updateFields.status}, but not to completed. No schedule updates needed.`);
    }

    return res.status(200).json({
      success: true,
      message: 'Maintenance contract updated successfully',
      data: updatedContract
    });
  } catch (error) {
    console.error('Error inside updateMaintenanceContract catch block:', error);
    // Log the specific validation error if available
    if (error.name === 'ValidationError') {
        console.error('Mongoose Validation Error details:', JSON.stringify(error.errors, null, 2));
    }
    return res.status(500).json({
      success: false,
      message: error.message || 'Error updating maintenance contract'
    });
  }
};

// @desc    Add work log to maintenance contract
// @route   POST /api/maintenance-contracts/:id/logs
// @access  Private (Admin, Fleet Manager, Technician)
exports.addWorkLog = asyncHandler(async (req, res, next) => {
  const contract = await MaintenanceContract.findById(req.params.id);

  if (!contract) {
    return next(new ErrorResponse(`Maintenance contract not found with id of ${req.params.id}`, 404));
  }

  // Add technician and timestamp to work log
  req.body.technician = req.user.id;
  req.body.timestamp = Date.now();

  contract.workLogs.push(req.body);
  await contract.save();

  res.status(200).json({
    success: true,
    data: contract
  });
});

// @desc    Get vehicle maintenance history
// @route   GET /api/maintenance-contracts/vehicle/:vehicleId
// @access  Private
exports.getVehicleMaintenanceHistory = asyncHandler(async (req, res, next) => {
  const contracts = await MaintenanceContract.find({ vehicle: req.params.vehicleId })
    .populate('technician', 'fullName')
    .populate('workLogs.technician', 'fullName')
    .sort('-createdAt');

  res.status(200).json({
    success: true,
    count: contracts.length,
    data: contracts
  });
});

// @desc    Get technician tasks
// @route   GET /api/maintenance-contracts/technician/:technicianId
// @access  Private (Admin, Fleet Manager, Technician)
exports.getTechnicianTasks = asyncHandler(async (req, res, next) => {
  // Ensure technicians can only view their own tasks
  if (req.user.role === 'Technician' && req.user.id !== req.params.technicianId) {
    return next(new ErrorResponse('Not authorized to access other technician tasks', 403));
  }

  const contracts = await MaintenanceContract.find({
    technician: req.params.technicianId,
    status: { $in: ['pending', 'in_progress'] }
  })
    .populate('vehicle', 'brand model licensePlate')
    .sort('-createdAt');

  res.status(200).json({
    success: true,
    count: contracts.length,
    data: contracts
  });
});

// @desc    Delete maintenance contract
// @route   DELETE /api/maintenance-contracts/:id
// @access  Private (Admin, Fleet Manager)
exports.deleteMaintenanceContract = asyncHandler(async (req, res) => {
  try {
    const contract = await MaintenanceContract.findById(req.params.id);
    if (!contract) {
      return res.status(404).json({
        success: false,
        message: 'Maintenance contract not found'
      });
    }

    // Delete associated attachments
    if (contract.attachments && contract.attachments.length > 0) {
      for (const attachment of contract.attachments) {
        try {
          const filename = typeof attachment === 'string' ? attachment : attachment.filename;
          if (filename) {
            await fs.unlink(path.join(__dirname, '..', 'uploads', filename)).catch(err => {
              console.error('Error deleting attachment:', err);
            });
          }
        } catch (err) {
          console.error('Error processing attachment:', err);
        }
      }
    }

    // Reset vehicle status to Available if it was under maintenance
    if (contract.vehicle) {
      const vehicle = await Vehicle.findById(contract.vehicle);
      if (vehicle && vehicle.status === 'Under Maintenance') {
        await Vehicle.findByIdAndUpdate(contract.vehicle, {
          status: 'Available'
        });
      }
    }

    // Delete the contract using deleteOne
    await MaintenanceContract.deleteOne({ _id: contract._id });

    res.status(200).json({
      success: true,
      message: 'Maintenance contract deleted successfully'
    });
  } catch (error) {
    console.error('Error in deleteMaintenanceContract:', error);
    res.status(500).json({
      success: false,
      message: 'Error deleting maintenance contract',
      error: error.message
    });
  }
});

// Get all maintenance contracts
exports.getAllMaintenanceContracts = async (req, res) => {
  try {
    const contracts = await MaintenanceContract.find()
      .populate('vehicle')
      .populate('technician', 'fullName email')
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: contracts.length,
      data: contracts
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching maintenance contracts',
      error: error.message
    });
  }
};

// Get single maintenance contract
exports.getMaintenanceContract = async (req, res) => {
  try {
    const contract = await MaintenanceContract.findById(req.params.id)
      .populate('vehicle')
      .populate('technician', 'fullName email');

    if (!contract) {
      return res.status(404).json({
        success: false,
        message: 'Maintenance contract not found'
      });
    }

    res.status(200).json({
      success: true,
      data: contract
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching maintenance contract',
      error: error.message
    });
  }
};

// Export the module
module.exports = exports; 