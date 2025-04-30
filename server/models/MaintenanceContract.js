const mongoose = require('mongoose');

const workLogSchema = new mongoose.Schema({
  description: {
    type: String,
    required: [true, 'Please add a description of the work performed']
  },
  technician: {
    type: mongoose.Schema.ObjectId,
    ref: 'User',
    required: true
  },
  timestamp: {
    type: Date,
    default: Date.now
  },
  partsUsed: [{
    name: String,
    quantity: Number,
    cost: Number
  }],
  laborHours: {
    type: Number,
    min: 0
  }
});

const attachmentSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'File name is required']
  },
  url: {
    type: String,
    required: [true, 'File URL is required']
  },
  mimeType: {
    type: String,
    required: [true, 'File type is required']
  },
  size: {
    type: Number,
    required: [true, 'File size is required']
  },
  uploadedBy: {
    type: mongoose.Schema.ObjectId,
    ref: 'User',
    required: true
  },
  uploadDate: {
    type: Date,
    default: Date.now
  }
});

const MaintenanceContractSchema = new mongoose.Schema({
  vehicle: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Vehicle',
    required: [true, 'Vehicle is required']
  },
  type: {
    type: String,
    enum: ['preventive', 'corrective'],
    required: [true, 'Maintenance type is required']
  },
  description: {
    type: String,
    required: [true, 'Description is required'],
    minlength: [10, 'Description must be at least 10 characters']
  },
  priority: {
    type: String,
    enum: ['low', 'medium', 'high'],
    required: [true, 'Priority level is required']
  },
  startDate: {
    type: Date,
    required: [true, 'Start date is required']
  },
  technician: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Technician is required']
  },
  status: {
    type: String,
    enum: ['pending', 'in_progress', 'completed', 'cancelled'],
    default: 'pending'
  },
  actualCost: {
    type: Number,
    min: [0, 'Repair cost cannot be negative'],
    default: 0
  },
  completionDate: {
    type: Date
  },
  workLogs: [workLogSchema],
  attachments: [attachmentSchema],
  workDescription: {
    type: String,
    default: ''
  },
  notes: {
    type: String,
    default: ''
  },
  maintenanceScheduleId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'MaintenanceSchedule',
    default: null
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Add index for efficient querying
MaintenanceContractSchema.index({ vehicle: 1, startDate: -1 });
MaintenanceContractSchema.index({ status: 1 });
MaintenanceContractSchema.index({ technician: 1 });

// Middleware to validate technician role
MaintenanceContractSchema.pre('save', async function(next) {
  if (this.isModified('technician')) {
    const User = mongoose.model('User');
    const technician = await User.findById(this.technician);
    
    if (!technician || technician.role !== 'Technician') {
      const error = new Error('Invalid technician assignment. User must have Technician role.');
      return next(error);
    }
  }
  this.updatedAt = Date.now();
  next();
});

// Virtual for duration in days
MaintenanceContractSchema.virtual('durationDays').get(function() {
  if (!this.completionDate) return null;
  const diff = this.completionDate - this.startDate;
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
});

// Method to calculate total cost from work logs
MaintenanceContractSchema.methods.calculateTotalCost = function() {
  let total = 0;
  this.workLogs.forEach(log => {
    // Add parts cost
    if (log.partsUsed) {
      log.partsUsed.forEach(part => {
        total += (part.cost || 0) * (part.quantity || 1);
      });
    }
    // Add labor cost (assuming a fixed rate per hour)
    if (log.laborHours) {
      total += log.laborHours * 50; // Assuming $50 per hour labor rate
    }
  });
  return total;
};

module.exports = mongoose.model('MaintenanceContract', MaintenanceContractSchema); 