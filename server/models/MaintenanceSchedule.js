const mongoose = require('mongoose');

const MaintenanceScheduleSchema = new mongoose.Schema({
  vehicle: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Vehicle',
    required: [true, 'Vehicle is required']
  },
  taskName: {
    type: String,
    required: [true, 'Task name is required']
  },
  description: {
    type: String,
    required: [true, 'Description is required']
  },
  interval: {
    km: {
      type: Number,
      required: [true, 'Kilometer interval is required']
    },
    months: {
      type: Number,
      required: [true, 'Month interval is required']
    }
  },
  lastCompletedDate: {
    type: Date,
    default: null
  },
  lastCompletedMileage: {
    type: Number,
    default: 0
  },
  priority: {
    type: String,
    enum: ['low', 'medium', 'high'],
    default: 'medium'
  },
  status: {
    type: String,
    enum: ['upcoming', 'due', 'overdue', 'SCHEDULED'],
    default: 'upcoming'
  },
  pendingContract: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'MaintenanceContract',
    default: null
  },
  notifications: [{
    type: {
      type: String,
      enum: ['email', 'system'],
      required: true
    },
    threshold: {
      type: Number,
      required: true
    },
    sent: {
      type: Boolean,
      default: false
    }
  }],
  createdAt: {
    type: Date,
    default: Date.now
  }
});

// Calculate next due date and mileage
MaintenanceScheduleSchema.virtual('nextDue').get(function() {
  const lastDate = this.lastCompletedDate || this.createdAt;
  const lastMileage = this.lastCompletedMileage || 0;

  return {
    date: new Date(lastDate.setMonth(lastDate.getMonth() + this.interval.months)),
    mileage: lastMileage + this.interval.km
  };
});

module.exports = mongoose.model('MaintenanceSchedule', MaintenanceScheduleSchema); 