const mongoose = require('mongoose');

const FuelLogSchema = new mongoose.Schema({
  vehicle: {
    type: mongoose.Schema.ObjectId,
    ref: 'Vehicle',
    required: true
  },
  driver: {
    type: mongoose.Schema.ObjectId,
    ref: 'User',
    required: true
  },
  date: {
    type: Date,
    required: [true, 'Please add a date'],
    default: Date.now
  },
  odometerReading: {
    type: Number,
    required: [true, 'Please add the odometer reading']
  },
  volume: {
    type: Number,
    required: [true, 'Please add the fuel volume']
  },
  pricePerLiter: {
    type: Number,
    required: [true, 'Please add the price per liter']
  },
  totalCost: {
    type: Number,
    required: [true, 'Please add the total cost']
  },
  location: {
    type: String,
    required: [true, 'Please add the fuel station location']
  },
  notes: {
    type: String,
    maxlength: [500, 'Notes cannot be more than 500 characters']
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

// Calculate fuel efficiency (km/L)
FuelLogSchema.methods.calculateEfficiency = function(previousOdometerReading) {
  if (previousOdometerReading) {
    const distance = this.odometerReading - previousOdometerReading;
    return distance / this.volume;
  }
  return null;
};

module.exports = mongoose.model('FuelLog', FuelLogSchema); 