#!/usr/bin/env node

/**
 * This script tests the production build locally before deployment.
 * It builds the client, sets NODE_ENV to production, and starts the server.
 * 
 * Usage: node scripts/test-production.js
 */

const { exec } = require('child_process');
const path = require('path');
const fs = require('fs');

// Function to execute a command
function execCommand(command, cwd = process.cwd()) {
  return new Promise((resolve, reject) => {
    console.log(`\nExecuting: ${command} in ${cwd}`);
    
    const childProcess = exec(command, { cwd }, (error, stdout, stderr) => {
      if (error) {
        console.error(`\nError executing command: ${error.message}`);
        reject(error);
        return;
      }
      resolve({ stdout, stderr });
    });
    
    // Stream output to console
    childProcess.stdout.pipe(process.stdout);
    childProcess.stderr.pipe(process.stderr);
  });
}

async function testProduction() {
  console.log('\n=== Testing Fleet Management App in Production Mode ===\n');
  
  try {
    // 1. Build the client
    console.log('\n1. Building the client application...');
    await execCommand('npm run build', path.join(process.cwd(), 'client'));
    
    // 2. Check if client build was successful
    const buildPath = path.join(process.cwd(), 'client', 'build');
    if (fs.existsSync(buildPath)) {
      console.log('\nClient build successfully created at:', buildPath);
    } else {
      throw new Error('Client build failed - build directory not found');
    }
    
    // 3. Start the server in production mode
    console.log('\n3. Starting server in production mode...');
    console.log('\nThe server will now start. Press Ctrl+C to stop it when done testing.');
    console.log('Visit http://localhost:5000 to test the production build.');
    console.log('\nIMPORTANT: Make sure your .env file contains all necessary environment variables.');
    
    // Set NODE_ENV to production and start the server
    process.env.NODE_ENV = 'production';
    await execCommand('npm start');
    
  } catch (error) {
    console.error('\nError during production test:', error);
    process.exit(1);
  }
}

// Run the test
testProduction(); 