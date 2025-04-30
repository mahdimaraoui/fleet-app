const mongoose = require('mongoose');

const VehicleLocationSchema = new mongoose.Schema({
  vehicle: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Vehicle',
    required: [true, 'Vehicle ID is required']
  },
  latitude: {
    type: Number, 
    required: [true, 'Latitude is required'],
    min: -90,
    max: 90
  },
  longitude: {
    type: Number,
    required: [true, 'Longitude is required'],
    min: -180,
    max: 180
  },
  speed: {
    type: Number,
    default: 0
  },
  heading: {
    type: Number,
    min: 0,
    max: 360,
    default: 0
  },
  timestamp: {
    type: Date,
    default: Date.now
  },
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

// Index for efficient querying
VehicleLocationSchema.index({ vehicle: 1, timestamp: -1 });
VehicleLocationSchema.index({ isActive: 1 });

// Create a compound geospatial index for location-based queries
VehicleLocationSchema.index({ 
  location: '2dsphere'
});

module.exports = mongoose.model('VehicleLocation', VehicleLocationSchema); 