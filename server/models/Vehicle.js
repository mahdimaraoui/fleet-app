const mongoose = require('mongoose');

const VehicleSchema = new mongoose.Schema({
  brand: {
    type: String,
    required: [true, 'Brand is required'],
    trim: true
  },
  model: {
    type: String,
    required: [true, 'Model is required'],
    trim: true
  },
  licensePlate: {
    type: String,
    required: [true, 'License plate is required'],
    unique: true,
    trim: true,
    uppercase: true,
    validate: {
      validator: function(v) {
        return /^[A-Z0-9\s-]+$/.test(v.toUpperCase());
      },
      message: props => `${props.value} is not a valid license plate. License plate can only contain letters, numbers, spaces and hyphens`
    }
  },
  year: {
    type: Number,
    required: [true, 'Year is required'],
    min: [1900, 'Year must be 1900 or later'],
    max: [new Date().getFullYear(), 'Year cannot be in the future']
  },
  mileage: {
    type: Number,
    default: 0,
    min: [0, 'Mileage cannot be negative']
  },
  assignedDriver: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  status: {
    type: String,
    enum: ['Available', 'Under Maintenance', 'Out of Service'],
    default: 'Available'
  },
  fuelType: {
    type: String,
    required: [true, 'Fuel type is required'],
    enum: ['Gasoline', 'Diesel', 'Electric', 'Hybrid', 'LPG']
  },
  vehiclePicture: {
    type: String,
    default: 'default-vehicle.png'
  },
  onboardEquipment: [{
    type: String,
    enum: ['GPS', 'Radio', 'Dashcam', 'Air Conditioning', 'Bluetooth']
  }]
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual field for maintenance contracts
VehicleSchema.virtual('maintenanceContracts', {
  ref: 'MaintenanceContract',
  localField: '_id',
  foreignField: 'vehicle'
});

// Pre-save middleware to normalize license plate
VehicleSchema.pre('save', function(next) {
  if (this.licensePlate) {
    this.licensePlate = this.licensePlate.trim().toUpperCase();
  }
  next();
});

// Pre-update middleware
VehicleSchema.pre('findOneAndUpdate', function(next) {
  const update = this.getUpdate();
  if (update.licensePlate) {
    update.licensePlate = update.licensePlate.trim().toUpperCase();
  }
  next();
});

// Create a non-unique index for license plate with case-insensitive collation for better query performance
VehicleSchema.index(
  { licensePlate: 1 },
  { 
    collation: { locale: 'en', strength: 2 },
    background: true
  }
);

// Static method to check if a driver is already assigned to a vehicle
VehicleSchema.statics.isDriverAssigned = async function(driverId, excludeVehicleId = null) {
  const query = { assignedDriver: driverId };
  if (excludeVehicleId) {
    query._id = { $ne: excludeVehicleId };
  }
  const vehicle = await this.findOne(query);
  return !!vehicle;
};

module.exports = mongoose.model('Vehicle', VehicleSchema); 