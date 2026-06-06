const express = require('express');
const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

app.use(cors());
app.use(express.json());
app.use(express.static('public'));

const client = new Client({
  authStrategy: new LocalAuth({
    clientId: 'whatsapp-web-clone'
  }),
  puppeteer: {
    headless: true,
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-accelerated-2d-canvas',
      '--no-first-run',
      '--no-zygote',
      '--disable-gpu'
    ]
  }
});

let isConnected = false;
let qrCodeData = null;

client.on('qr', async (qr) => {
  console.log('QR Code received');
  qrCodeData = await qrcode.toDataURL(qr);
  io.emit('qr', qrCodeData);
});

client.on('ready', () => {
  console.log('Client is ready!');
  isConnected = true;
  qrCodeData = null;
  io.emit('ready', 'Connected to WhatsApp');
});

client.on('authenticated', () => {
  console.log('Client is authenticated');
  io.emit('authenticating', 'Completing authentication...');
});

client.on('auth_failure', (msg) => {
  console.error('Authentication failure:', msg);
  io.emit('auth_failure', msg);
});

client.on('message', (msg) => {
  io.emit('message', {
    from: msg.from,
    to: msg.to,
    body: msg.body,
    timestamp: msg.timestamp,
    fromMe: msg.fromMe
  });
});

client.on('disconnected', (reason) => {
  console.log('Client was disconnected:', reason);
  isConnected = false;
  io.emit('disconnected', reason);
});

// API Routes
app.get('/api/status', (req, res) => {
  res.json({ 
    connected: isConnected,
    qrAvailable: !!qrCodeData
  });
});

app.get('/api/qr', (req, res) => {
  if (qrCodeData) {
    res.json({ qr: qrCodeData });
  } else {
    res.status(404).json({ error: 'No QR code available' });
  }
});

app.get('/api/chats', async (req, res) => {
  if (!isConnected) {
    return res.status(400).json({ error: 'Not connected to WhatsApp' });
  }
  try {
    const chats = await client.getChats();
    const chatData = chats.map(chat => ({
      id: chat.id._serialized,
      name: chat.name,
      isGroup: chat.isGroup,
      timestamp: chat.timestamp,
      unreadCount: chat.unreadCount
    }));
    res.json({ chats: chatData });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/chats/:chatId/messages', async (req, res) => {
  if (!isConnected) {
    return res.status(400).json({ error: 'Not connected to WhatsApp' });
  }
  try {
    const chat = await client.getChatById(req.params.chatId);
    const messages = await chat.fetchMessages({ limit: 50 });
    const messageData = messages.map(msg => ({
      id: msg.id._serialized,
      from: msg.from,
      to: msg.to,
      body: msg.body,
      timestamp: msg.timestamp,
      fromMe: msg.fromMe
    }));
    res.json({ messages: messageData });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/send', async (req, res) => {
  if (!isConnected) {
    return res.status(400).json({ error: 'Not connected to WhatsApp' });
  }
  try {
    const { chatId, message } = req.body;
    const msg = await client.sendMessage(chatId, message);
    res.json({ success: true, messageId: msg.id._serialized });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/profile/:number', async (req, res) => {
  if (!isConnected) {
    return res.status(400).json({ error: 'Not connected to WhatsApp' });
  }
  try {
    const number = req.params.number;
    const chatId = number + '@c.us';
    const profile = await client.getNumberProfile(chatId);
    res.json({ 
      success: true,
      number: number,
      name: profile.name,
      pictureUrl: profile.profilePictureUrl
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Socket.IO connection
io.on('connection', (socket) => {
  console.log('Client connected');
  
  if (qrCodeData) {
    socket.emit('qr', qrCodeData);
  }
  
  if (isConnected) {
    socket.emit('ready', 'Connected to WhatsApp');
  }
  
  socket.on('disconnect', () => {
    console.log('Client disconnected');
  });
});

// Initialize WhatsApp client
client.initialize();

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`Open http://localhost:${PORT} in your browser`);
});
