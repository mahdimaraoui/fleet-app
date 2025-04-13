const driverRoutes = require('./routes/driver');

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/vehicles', vehicleRoutes);
app.use('/api/maintenance-contracts', maintenanceContractRoutes);
app.use('/api/driver', driverRoutes); 