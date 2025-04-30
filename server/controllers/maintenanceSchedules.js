const MaintenanceSchedule = require('../models/MaintenanceSchedule');
const Vehicle = require('../models/Vehicle');
const asyncHandler = require('../middleware/async');
const MaintenanceContract = require('../models/MaintenanceContract');

// @desc    Get all maintenance schedules
// @route   GET /api/maintenance-schedules
// @access  Private (Fleet Manager)
exports.getMaintenanceSchedules = asyncHandler(async (req, res) => {
  const schedules = await MaintenanceSchedule.find()
    .populate('vehicle', 'brand model licensePlate mileage')
    .sort({ nextDueDate: 1, priority: -1 });

  res.status(200).json({
    success: true,
    data: schedules
  });
});

// @desc    Get maintenance schedules for a specific vehicle
// @route   GET /api/maintenance-schedules/vehicle/:vehicleId
// @access  Private
exports.getVehicleSchedules = asyncHandler(async (req, res) => {
  const schedules = await MaintenanceSchedule.find({ vehicle: req.params.vehicleId })
    .populate('vehicle', 'brand model licensePlate mileage')
    .sort({ nextDueDate: 1 });

  res.status(200).json({
    success: true,
    data: schedules
  });
});

// @desc    Get due maintenance tasks
// @route   GET /api/maintenance-schedules/due
// @access  Private
exports.getDueMaintenanceTasks = asyncHandler(async (req, res) => {
  try {
    console.log("===== MAINTENANCE TASKS CALCULATION =====");
    
    // First, ensure all vehicles have maintenance schedules
    await createDefaultSchedulesIfNeeded();
    
    // Debug option to repair stuck schedules
    if (req.query.repair === 'true') {
      await repairStuckSchedules();
    }
    
    // Now, get all maintenance schedules - this is the source of truth
    const schedules = await MaintenanceSchedule.find()
      .populate('vehicle', '_id brand model licensePlate mileage year')
      .sort('status');
    
    console.log(`Found ${schedules.length} maintenance schedules`);
    
    const dueMaintenanceTasks = [];
    
    // Process each schedule
    for (const schedule of schedules) {
      if (!schedule.vehicle) {
        console.log(`Schedule ${schedule._id} has no vehicle - skipping`);
        continue;
      }
      
      // Get vehicle info
      const vehicle = schedule.vehicle;
      const currentMileage = Number(vehicle.mileage || 0);
      
      console.log(`\nProcessing schedule: ${schedule.taskName} for vehicle ${vehicle.licensePlate}`);
      console.log(`  Schedule ID: ${schedule._id}`);
      console.log(`  Vehicle mileage: ${currentMileage} km`);
      console.log(`  Schedule status: ${schedule.status}`);
      
      // CRITICAL: Calculate next service point based on last completed + interval
      // This is the fixed threshold that only changes when maintenance is completed
      const lastCompletedMileage = schedule.lastCompletedMileage || 0;
      const intervalKm = schedule.interval.km;
      const nextServiceKm = lastCompletedMileage + intervalKm;
      
      console.log(`  Last completed: ${lastCompletedMileage} km`);
      console.log(`  Interval: ${intervalKm} km`);
      console.log(`  Next service due at: ${nextServiceKm} km`);
      
      // Calculate remaining km to next service
      const remainingKm = nextServiceKm - currentMileage;
      console.log(`  Remaining: ${remainingKm} km`);
      console.log(`  Is overdue? ${currentMileage >= nextServiceKm}`);
      
      // Check for pending contracts
      const pendingContract = await MaintenanceContract.findOne({
        maintenanceScheduleId: schedule._id,
        status: { $in: ['pending', 'in_progress'] }
      });
      
      if (pendingContract) {
        console.log(`  Found linked pending contract: ${pendingContract._id}`);
      } else {
        const anyLinkingContract = await MaintenanceContract.findOne({
          description: { $regex: schedule.taskName, $options: 'i' },
          vehicle: vehicle._id,
          status: { $in: ['pending', 'in_progress'] }
        });
        
        if (anyLinkingContract) {
          console.log(`  Found potential unlinked contract: ${anyLinkingContract._id}`);
          console.log(`  Manually linking contract to schedule`);
          
          anyLinkingContract.maintenanceScheduleId = schedule._id;
          schedule.pendingContract = anyLinkingContract._id;
          
          await anyLinkingContract.save();
          await schedule.save();
          
          console.log(`  Contract and schedule linked successfully`);
        }
      }
      
      // Determine status based on fixed thresholds
      let displayStatus;
      
      // First priority: If there's a pending contract, it's always SCHEDULED
      if (pendingContract) {
        displayStatus = 'SCHEDULED';
        console.log(`  STATUS: SCHEDULED - Task has a pending contract`);
      } 
      // Otherwise, use the comparison between current mileage and fixed next service mileage
      else if (currentMileage >= nextServiceKm) {
        // IMPORTANT: If current mileage exceeds the next service mileage, it's OVERDUE
        displayStatus = 'OVERDUE';
        console.log(`  STATUS: OVERDUE - Current mileage (${currentMileage}) exceeds next service point (${nextServiceKm})`);
      } 
      else if (nextServiceKm - currentMileage <= 500) {
        displayStatus = 'DUE SOON';
        console.log(`  STATUS: DUE SOON - Due within ${nextServiceKm - currentMileage} km`);
      } 
      else {
        displayStatus = 'UPCOMING';
        console.log(`  STATUS: UPCOMING - Due in ${nextServiceKm - currentMileage} km`);
      }
      
      // Update database status if it doesn't match determined status
      // This is just for accurate status representation - doesn't change the thresholds
      if ((displayStatus === 'OVERDUE' && schedule.status !== 'overdue') || 
          (displayStatus !== 'OVERDUE' && schedule.status === 'overdue')) {
        
        // Only update the status in database, not the thresholds
        const newStatus = displayStatus === 'OVERDUE' ? 'overdue' : 'upcoming';
        console.log(`  Updating database status from '${schedule.status}' to '${newStatus}'`);
        
        schedule.status = newStatus;
        await schedule.save();
        console.log(`  Database status updated successfully`);
      }
      
      // Create task with ALL fields the frontend component might expect
      const maintenanceTask = {
        _id: schedule._id,
        vehicleId: vehicle._id,
        name: schedule.taskName,
        taskName: schedule.taskName,
        description: schedule.description,
        intervalKm: intervalKm,
        serviceInterval: intervalKm,
        lastServiceMileage: lastCompletedMileage,
        nextServiceKm: nextServiceKm,
        dueMileage: nextServiceKm,
        status: displayStatus,
        remainingKm: Math.abs(remainingKm),
        isOverdue: currentMileage >= nextServiceKm,
        pendingContract: pendingContract ? pendingContract._id : null,
        priority: schedule.priority,
        
        // Include vehicle information in multiple formats for compatibility
        vehicle: {
          _id: vehicle._id,
          make: vehicle.brand,
          model: vehicle.model,
          year: vehicle.year,
          licensePlate: vehicle.licensePlate,
          currentMileage: currentMileage
        },
        
        // Add these fields to exactly match what the frontend expects
        licensePlate: vehicle.licensePlate,
        vehicleName: `${vehicle.brand || ''} ${vehicle.model || ''}`.trim(),
        currentMileage: currentMileage
      };
      
      // Add to tasks list
      dueMaintenanceTasks.push(maintenanceTask);
    }
    
    // Sort by priority
    const statusPriority = {
      'OVERDUE': 0,
      'DUE SOON': 1,
      'SCHEDULED': 2, 
      'UPCOMING': 3
    };
    
    dueMaintenanceTasks.sort((a, b) => {
      const statusDiff = statusPriority[a.status] - statusPriority[b.status];
      if (statusDiff !== 0) return statusDiff;
      return a.remainingKm - b.remainingKm;
    });
    
    console.log(`Total maintenance tasks generated: ${dueMaintenanceTasks.length}`);
    if (dueMaintenanceTasks.length > 0) {
      console.log("Sample task:", JSON.stringify(dueMaintenanceTasks[0], null, 2));
    }
    console.log("===== END OF MAINTENANCE TASKS CALCULATION =====");
    
    return res.status(200).json({
      success: true,
      count: dueMaintenanceTasks.length,
      data: dueMaintenanceTasks
    });
  } catch (error) {
    console.error('Error in getDueMaintenanceTasks:', error);
    return res.status(500).json({
      success: false,
      error: 'Server Error'
    });
  }
});

// @desc    Get and repair stuck schedules
// @route   GET /api/maintenance-schedules/repair
// @access  Private (Fleet Manager)
exports.repairSchedules = asyncHandler(async (req, res) => {
  try {
    console.log("===== REPAIRING STUCK MAINTENANCE SCHEDULES =====");
    
    const stuckSchedules = await repairStuckSchedules();
    
    return res.status(200).json({
      success: true,
      message: `Repaired ${stuckSchedules.length} stuck maintenance schedules`,
      data: stuckSchedules
    });
  } catch (error) {
    console.error('Error repairing schedules:', error);
    return res.status(500).json({
      success: false,
      error: 'Server Error'
    });
  }
});

// Helper function to repair stuck schedules
const repairStuckSchedules = async () => {
  try {
    console.log("Checking for stuck overdue maintenance schedules...");
    
    // Get all vehicles
    const vehicles = await Vehicle.find();
    console.log(`Found ${vehicles.length} vehicles to check`);
    
    // Find all overdue schedules
    const overdueSchedules = await MaintenanceSchedule.find({ status: 'overdue' })
      .populate('vehicle', '_id brand model licensePlate mileage');
    
    console.log(`Found ${overdueSchedules.length} overdue schedules to inspect`);
    
    const repairedSchedules = [];
    
    // Check each overdue schedule
    for (const schedule of overdueSchedules) {
      console.log(`\nInspecting overdue schedule: ${schedule._id}`);
      console.log(`  Task: ${schedule.taskName}`);
      console.log(`  Vehicle: ${schedule.vehicle?.licensePlate || 'Unknown'}`);
      
      // Get vehicle mileage
      const vehicle = schedule.vehicle;
      if (!vehicle) {
        console.log(`  Missing vehicle - skipping`);
        continue;
      }
      
      const currentMileage = vehicle.mileage || 0;
      const lastCompletedMileage = schedule.lastCompletedMileage || 0;
      const intervalKm = schedule.interval.km;
      const nextServiceKm = lastCompletedMileage + intervalKm;
      
      console.log(`  Current mileage: ${currentMileage}km`);
      console.log(`  Last completed: ${lastCompletedMileage}km`);
      console.log(`  Interval: ${intervalKm}km`);
      console.log(`  Next service due: ${nextServiceKm}km`);
      
      // FIXED: Prioritize finding contracts that are specifically linked to this schedule
      // Option 1: First try to find contracts with the exact maintenanceScheduleId linkage
      let completedContracts = await MaintenanceContract.find({
        maintenanceScheduleId: schedule._id,
        status: 'completed',
        completionDate: { $exists: true }
      }).sort('-completionDate');
      
      // Option 2: If no direct links, use more strict regex matching with word boundaries
      if (completedContracts.length === 0) {
        // Create a more precise regex that matches the exact task name
        // Using word boundaries \b to prevent partial matches
        const taskNamePattern = new RegExp(`\\b${schedule.taskName.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&')}\\b`, 'i');
        
        completedContracts = await MaintenanceContract.find({
          vehicle: vehicle._id,
          description: { $regex: taskNamePattern },
          status: 'completed',
          completionDate: { $exists: true }
        }).sort('-completionDate');
        
        console.log(`  Found ${completedContracts.length} potential matching contracts using strict task name matching`);
      } else {
        console.log(`  Found ${completedContracts.length} contracts directly linked to this schedule`);
      }
      
      if (completedContracts.length > 0) {
        const mostRecentContract = completedContracts[0];
        console.log(`  Found completed contract that matches this task: ${mostRecentContract._id}`);
        console.log(`  Completion date: ${mostRecentContract.completionDate}`);
        
        // Fix: This schedule should have been updated when the contract was completed
        // Update it to reflect the most recent completion
        const oldLastCompleted = schedule.lastCompletedMileage;
        
        // Update schedule with the vehicle mileage at time of contract completion
        schedule.lastCompletedDate = mostRecentContract.completionDate;
        schedule.lastCompletedMileage = currentMileage;
        schedule.status = 'upcoming';
        schedule.pendingContract = null;
        
        await schedule.save();
        
        console.log(`  REPAIRED: Updated lastCompletedMileage from ${oldLastCompleted}km to ${currentMileage}km`);
        console.log(`  New next service due: ${currentMileage + intervalKm}km`);
        console.log(`  Status reset to: ${schedule.status}`);
        
        repairedSchedules.push({
          _id: schedule._id,
          taskName: schedule.taskName,
          vehicle: vehicle.licensePlate,
          oldLastCompleted: oldLastCompleted,
          newLastCompleted: currentMileage,
          oldNextDue: oldLastCompleted + intervalKm,
          newNextDue: currentMileage + intervalKm
        });
      } else {
        // No completed contracts found, but check if schedule is very outdated
        // This detects cases where the next service due is way behind the current mileage
        if (currentMileage > nextServiceKm + intervalKm) {
          console.log(`  No matching completed contracts, but schedule is severely outdated`);
          console.log(`  Current mileage (${currentMileage}km) exceeds next service (${nextServiceKm}km) by more than one interval`);
          
          // Calculate a reasonable new lastCompletedMileage
          const serviceMultiplier = Math.floor(currentMileage / intervalKm);
          const newLastCompletedMileage = serviceMultiplier * intervalKm;
          
          // Only update if we'll set it to something newer
          if (newLastCompletedMileage > lastCompletedMileage) {
            const oldLastCompleted = schedule.lastCompletedMileage;
            
            schedule.lastCompletedDate = new Date();
            schedule.lastCompletedMileage = newLastCompletedMileage;
            schedule.status = 'upcoming';
            
            await schedule.save();
            
            console.log(`  REPAIRED: Updated lastCompletedMileage from ${oldLastCompleted}km to ${newLastCompletedMileage}km`);
            console.log(`  New next service due: ${newLastCompletedMileage + intervalKm}km`);
            console.log(`  Status reset to: ${schedule.status}`);
            
            repairedSchedules.push({
              _id: schedule._id,
              taskName: schedule.taskName,
              vehicle: vehicle.licensePlate,
              oldLastCompleted: oldLastCompleted,
              newLastCompleted: newLastCompletedMileage,
              oldNextDue: oldLastCompleted + intervalKm,
              newNextDue: newLastCompletedMileage + intervalKm
            });
          } else {
            console.log(`  No repair needed - lastCompletedMileage is already optimal`);
          }
        } else {
          console.log(`  No repair needed - schedule is not severely outdated`);
        }
      }
    }
    
    console.log(`Repaired ${repairedSchedules.length} stuck maintenance schedules`);
    return repairedSchedules;
  } catch (error) {
    console.error('Error repairing stuck schedules:', error);
    return [];
  }
};

// Helper function to create default maintenance schedules for vehicles
const createDefaultSchedulesIfNeeded = async () => {
  try {
    console.log("Checking if vehicles need default maintenance schedules...");
    
    // Get all vehicles
    const vehicles = await Vehicle.find();
    
    // Define default maintenance types
    const defaultMaintenanceTypes = [
      {
        taskName: 'Oil Change',
        description: 'Change engine oil and oil filter',
        interval: { km: 8000, months: 6 },
        priority: 'high'
      },
      {
        taskName: 'Tire Rotation',
        description: 'Rotate tires to ensure even wear',
        interval: { km: 10000, months: 12 },
        priority: 'medium'
      },
      {
        taskName: 'Brake Check',
        description: 'Inspect brake pads, rotors, and brake fluid',
        interval: { km: 15000, months: 12 },
        priority: 'high'
      }
    ];
    
    let schedulesCreated = 0;
    
    // For each vehicle, check if maintenance schedules exist
    for (const vehicle of vehicles) {
      for (const maintenanceType of defaultMaintenanceTypes) {
        // Check if this schedule already exists
        const existingSchedule = await MaintenanceSchedule.findOne({
          vehicle: vehicle._id,
          taskName: maintenanceType.taskName
        });
        
        // If it doesn't exist, create it
        if (!existingSchedule) {
          console.log(`Creating ${maintenanceType.taskName} schedule for vehicle ${vehicle.licensePlate}`);
          
          // IMPORTANT: Set up fixed initial thresholds
          // Calculate the last completed mileage as the most recent "interval point" BELOW current mileage
          const currentMileage = vehicle.mileage || 0;
          const intervalKm = maintenanceType.interval.km;
          const serviceMultiplier = Math.floor(currentMileage / intervalKm);
          const lastCompletedMileage = serviceMultiplier * intervalKm;
          
          console.log(`  Vehicle current mileage: ${currentMileage}km`);
          console.log(`  Interval: ${intervalKm}km`);
          console.log(`  Calculated initial lastCompletedMileage: ${lastCompletedMileage}km`);
          console.log(`  Next service will be due at: ${lastCompletedMileage + intervalKm}km`);
          
          // Determine initial status
          const nextServiceKm = lastCompletedMileage + intervalKm;
          const initialStatus = currentMileage >= nextServiceKm ? 'overdue' : 'upcoming';
          
          console.log(`  Initial status: ${initialStatus}`);
          
          const newSchedule = new MaintenanceSchedule({
            vehicle: vehicle._id,
            taskName: maintenanceType.taskName,
            description: maintenanceType.description,
            interval: maintenanceType.interval,
            lastCompletedDate: new Date(),
            lastCompletedMileage: lastCompletedMileage, // Fixed threshold based on intervals
            priority: maintenanceType.priority,
            status: initialStatus,
            notifications: [
              { type: 'system', threshold: 500, sent: false }
            ]
          });
          
          await newSchedule.save();
          schedulesCreated++;
        }
      }
    }
    
    console.log(`Created ${schedulesCreated} new maintenance schedules`);
  } catch (error) {
    console.error('Error creating default maintenance schedules:', error);
    // Don't throw, just log the error
  }
};

// @desc    Create maintenance schedule
// @route   POST /api/maintenance-schedules
// @access  Private (Fleet Manager)
exports.createMaintenanceSchedule = asyncHandler(async (req, res) => {
  console.log("Creating new maintenance schedule:", req.body);

  const vehicle = await Vehicle.findById(req.body.vehicle);
  if (!vehicle) {
    return res.status(404).json({
      success: false,
      message: 'Vehicle not found'
    });
  }

  // Set initial last completed values if not provided
  if (!req.body.lastCompletedDate) {
    req.body.lastCompletedDate = new Date();
    console.log("Setting initial lastCompletedDate:", req.body.lastCompletedDate);
  }
  if (!req.body.lastCompletedMileage) {
    req.body.lastCompletedMileage = vehicle.mileage || 0;
    console.log("Setting initial lastCompletedMileage:", req.body.lastCompletedMileage);
  }

  // Always start with "upcoming" status
  req.body.status = "upcoming";
  console.log("Setting initial status to 'upcoming'");

  // Create the schedule
  const schedule = await MaintenanceSchedule.create(req.body);
  
  // Calculate and log the next due mileage for clarity
  const nextDueKm = schedule.lastCompletedMileage + schedule.interval.km;
  console.log(`New maintenance schedule created - Task: ${schedule.taskName}`);
  console.log(`  Vehicle: ${vehicle.brand} ${vehicle.model} (${vehicle.licensePlate})`);
  console.log(`  Current vehicle mileage: ${vehicle.mileage}km`);
  console.log(`  Last completed mileage: ${schedule.lastCompletedMileage}km`);
  console.log(`  Interval: ${schedule.interval.km}km`);
  console.log(`  Next due at: ${nextDueKm}km`);
  console.log(`  Status: ${schedule.status}`);
  
  res.status(201).json({
    success: true,
    data: schedule
  });
});

// @desc    Update maintenance schedule
// @route   PUT /api/maintenance-schedules/:id
// @access  Private (Fleet Manager)
exports.updateMaintenanceSchedule = asyncHandler(async (req, res) => {
  let schedule = await MaintenanceSchedule.findById(req.params.id);

  if (!schedule) {
    return res.status(404).json({
      success: false,
      message: 'Maintenance schedule not found'
    });
  }

  schedule = await MaintenanceSchedule.findByIdAndUpdate(
    req.params.id,
    req.body,
    {
      new: true,
      runValidators: true
    }
  );

  res.status(200).json({
    success: true,
    data: schedule
  });
});

// @desc    Delete maintenance schedule
// @route   DELETE /api/maintenance-schedules/:id
// @access  Private (Fleet Manager)
exports.deleteMaintenanceSchedule = asyncHandler(async (req, res) => {
  const schedule = await MaintenanceSchedule.findById(req.params.id);

  if (!schedule) {
    return res.status(404).json({
      success: false,
      message: 'Maintenance schedule not found'
    });
  }

  await schedule.deleteOne();

  res.status(200).json({
    success: true,
    data: {}
  });
});

// @desc    Mark maintenance task as completed
// @route   PUT /api/maintenance-schedules/:id/complete
// @access  Private (Fleet Manager)
exports.completeMaintenanceTask = asyncHandler(async (req, res) => {
  const schedule = await MaintenanceSchedule.findById(req.params.id);

  if (!schedule) {
    return res.status(404).json({
      success: false,
      message: 'Maintenance schedule not found'
    });
  }

  const vehicle = await Vehicle.findById(schedule.vehicle);
  
  schedule.lastCompletedDate = new Date();
  schedule.lastCompletedMileage = vehicle.mileage || 0;
  schedule.status = 'upcoming';
  
  // Reset notification sent flags
  schedule.notifications.forEach(notification => {
    notification.sent = false;
  });

  await schedule.save();

  res.status(200).json({
    success: true,
    data: schedule
  });
}); 
