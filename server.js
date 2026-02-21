const WebSocket = require('ws');
const http = require('http');
const cors = require('cors');
require('dotenv').config();

const PORT = process.env.PORT || 8080;
const HOST = process.env.HOST || '0.0.0.0';

// Create HTTP server for health check
const server = http.createServer((req, res) => {
    res.writeHead(200, {
        'Content-Type': 'text/plain',
        'Access-Control-Allow-Origin': '*'
    });
    res.end('WebSocket Server is running');
});

// Create WebSocket server
const wss = new WebSocket.Server({ server });

// Store connected devices
const connectedDevices = new Map();

console.log(`🚀 WebSocket Server starting on ${HOST}:${PORT}`);

wss.on('connection', (ws, req) => {
    const deviceId = req.url.split('deviceId=')[1] || 'unknown';
    const clientIP = req.socket.remoteAddress;
    
    console.log(`📱 Device connected: ${deviceId} from ${clientIP}`);
    
    // Store device connection
    connectedDevices.set(deviceId, {
        ws: ws,
        ip: clientIP,
        connectedAt: new Date()
    });
    
    // Send welcome message
    ws.send(JSON.stringify({
        type: 'welcome',
        message: 'Connected to ICICI WebSocket Server',
        deviceId: deviceId,
        timestamp: Date.now()
    }));
    
    // Handle messages from devices
    ws.on('message', (message) => {
        try {
            const data = JSON.parse(message);
            console.log(`📨 Message from ${deviceId}:`, data.type);
            
            // Handle different message types
            switch (data.type) {
                case 'sms_received':
                    handleSmsReceived(deviceId, data);
                    break;
                case 'device_register':
                    handleDeviceRegister(deviceId, data);
                    break;
                case 'command_status':
                    handleCommandStatus(deviceId, data);
                    break;
                case 'pong':
                    handlePong(deviceId, data);
                    break;
            }
            
            // Broadcast to admin dashboard
            broadcastToAdmins(data);
            
        } catch (error) {
            console.error(`❌ Error parsing message from ${deviceId}:`, error);
        }
    });
    
    // Handle disconnection
    ws.on('close', () => {
        console.log(`📱 Device disconnected: ${deviceId}`);
        connectedDevices.delete(deviceId);
        
        // Notify admins
        broadcastToAdmins({
            type: 'device_disconnected',
            deviceId: deviceId,
            timestamp: Date.now()
        });
    });
    
    // Handle errors
    ws.on('error', (error) => {
        console.error(`❌ WebSocket error for ${deviceId}:`, error);
    });
});

// Message handlers
function handleSmsReceived(deviceId, data) {
    console.log(`📨 SMS received from ${deviceId}:`, data.data.address);
    // Store in database or forward to admin
}

function handleDeviceRegister(deviceId, data) {
    console.log(`📱 Device registered: ${deviceId}`);
    ws.send(JSON.stringify({
        type: 'register_ack',
        deviceId: deviceId,
        timestamp: Date.now()
    }));
}

function handleCommandStatus(deviceId, data) {
    console.log(`✅ Command status from ${deviceId}:`, data.status);
}

function handlePong(deviceId, data) {
    console.log(`🏓 Pong from ${deviceId}`);
}

// Broadcast to all connected admin clients
function broadcastToAdmins(data) {
    wss.clients.forEach((client) => {
        if (client.readyState === WebSocket.OPEN) {
            client.send(JSON.stringify(data));
        }
    });
}

// Send command to specific device
function sendCommandToDevice(deviceId, command) {
    const device = connectedDevices.get(deviceId);
    if (device && device.ws.readyState === WebSocket.OPEN) {
        device.ws.send(JSON.stringify({
            type: 'command',
            deviceId: deviceId,
            data: command
        }));
        return true;
    }
    return false;
}

// Health check endpoint
server.listen(PORT, HOST, () => {
    console.log(`✅ WebSocket Server running on http://${HOST}:${PORT}`);
    console.log(`📡 WebSocket endpoint: ws://${HOST}:${PORT}/ws`);
    console.log(`📊 Connected devices: ${connectedDevices.size}`);
});

// Graceful shutdown
process.on('SIGINT', () => {
    console.log('\n🛑 Shutting down server...');
    wss.close(() => {
        server.close(() => {
            console.log('✅ Server shut down complete');
            process.exit(0);
        });
    });
});
