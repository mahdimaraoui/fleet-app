const express = require('express');
const dotenv = require('dotenv');
const cors = require('cors');
const morgan = require('morgan');
const colors = require('colors');
const fileupload = require('express-fileupload');
const path = require('path');
const cookieParser = require('cookie-parser');
const { errorHandler } = require('./middleware/error');
const connectDB = require('./config/db');

// Load env vars
dotenv.config({ path: './config/config.env' });

// Route files
const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users');
const vehicleRoutes = require('./routes/vehicles');
const maintenanceContractRoutes = require('./routes/maintenanceContracts');
const driverRoutes = require('./routes/driver');
const maintenanceScheduleRoutes = require('./routes/maintenanceSchedules');
const maintenanceRoutes = require('./routes/maintenance');
const maintenanceReportsRoutes = require('./routes/maintenanceReports');
const fuelLogRoutes = require('./routes/fuelLogs');
const incidentRoutes = require('./routes/incidents');

const app = express();

// Connect to database
connectDB();

// Body parser
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: false, limit: '50mb' }));

// Enable CORS
app.use(cors());

// Dev logging middleware
if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}

// File uploading
app.use(fileupload());

// Cookie parser
app.use(cookieParser());

// Serve static files from the uploads directory
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Mount routers
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/vehicles', vehicleRoutes);
app.use('/api/maintenance-contracts', maintenanceContractRoutes);
app.use('/api/maintenance-schedules', maintenanceScheduleRoutes);
app.use('/api/maintenance', maintenanceRoutes);
app.use('/api/maintenance-reports', maintenanceReportsRoutes);
app.use('/api/driver', driverRoutes);
app.use('/api/fuel-logs', fuelLogRoutes);
app.use('/api/incidents', incidentRoutes);

// Error handler
app.use(errorHandler);

const PORT = process.env.PORT || 5000;

const server = app.listen(PORT, () => {
  console.log(`Server running in ${process.env.NODE_ENV} mode on port ${PORT}`.yellow.bold);
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (err, promise) => {
  console.log(`Error: ${err.message}`.red);
  // Close server & exit process
  server.close(() => process.exit(1));
}); 