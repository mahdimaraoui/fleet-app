const axios = require('axios');

const createFleetManager = async () => {
  const fleetManagerData = {
    fullName: 'Fleet Manager Admin',
    email: 'admin@fleetmanager.com',
    phone: '1234567890',
    password: 'Admin@123',
    idCardNumber: 'FM001',
    role: 'Fleet Manager'
  };

  try {
    console.log('Attempting to create Fleet Manager...');
    console.log('Data:', JSON.stringify(fleetManagerData, null, 2));
    
    const response = await axios.post('http://localhost:5000/api/auth/register', fleetManagerData);
    
    if (response.data.success) {
      console.log('Fleet Manager created successfully!');
      console.log('Response:', JSON.stringify(response.data, null, 2));
      console.log('\nYou can now login with:');
      console.log('Email:', fleetManagerData.email);
      console.log('Password:', fleetManagerData.password);
      
      // Try to login with the created credentials
      console.log('\nAttempting to login with created credentials...');
      const loginResponse = await axios.post('http://localhost:5000/api/auth/login', {
        email: fleetManagerData.email,
        password: fleetManagerData.password
      });
      
      if (loginResponse.data.success) {
        console.log('Login successful!');
        console.log('Token:', loginResponse.data.token);
      } else {
        console.error('Login failed:', loginResponse.data.message);
      }
    }
  } catch (error) {
    console.error('Error occurred:');
    if (error.response) {
      console.error('Response status:', error.response.status);
      console.error('Response data:', JSON.stringify(error.response.data, null, 2));
    } else if (error.request) {
      console.error('No response received');
      console.error('Request:', error.request);
    } else {
      console.error('Error:', error.message);
    }
    if (error.config) {
      console.error('Request URL:', error.config.url);
      console.error('Request method:', error.config.method);
      console.error('Request data:', error.config.data);
    }
  }
};

createFleetManager(); 