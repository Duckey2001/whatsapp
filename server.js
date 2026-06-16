const express = require('express');
const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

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
app.use('/uploads', express.static('uploads'));

// Create uploads directory if it doesn't exist
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir);
}

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB limit
  }
});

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
    fromMe: msg.fromMe,
    id: msg.id._serialized,
    ack: msg.ack
  });
});

client.on('message_ack', (msg, ack) => {
  io.emit('message_ack', {
    messageId: msg.id._serialized,
    ack: ack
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
      unreadCount: chat.unreadCount,
      isOnline: chat.isOnline || false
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
      fromMe: msg.fromMe,
      ack: msg.ack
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

app.post('/api/upload', upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded' });
  }
  res.json({
    success: true,
    filename: req.file.filename,
    originalname: req.file.originalname,
    mimetype: req.file.mimetype,
    size: req.file.size
  });
});

app.post('/api/send-media', async (req, res) => {
  if (!isConnected) {
    return res.status(400).json({ error: 'Not connected to WhatsApp' });
  }
  try {
    const { chatId, filename, caption } = req.body;
    const filePath = path.join(uploadsDir, filename);
    
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'File not found' });
    }
    
    const media = require('whatsapp-web.js').MessageMedia.fromFilePath(filePath);
    const msg = await client.sendMessage(chatId, media, { caption: caption || '' });
    
    res.json({ success: true, messageId: msg.id._serialized });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/chat/archive', async (req, res) => {
  if (!isConnected) {
    return res.status(400).json({ error: 'Not connected to WhatsApp' });
  }
  try {
    const { chatId } = req.body;
    const chat = await client.getChatById(chatId);
    await chat.archive();
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/chat/delete', async (req, res) => {
  if (!isConnected) {
    return res.status(400).json({ error: 'Not connected to WhatsApp' });
  }
  try {
    const { chatId } = req.body;
    const chat = await client.getChatById(chatId);
    await chat.delete();
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/chat/pin', async (req, res) => {
  if (!isConnected) {
    return res.status(400).json({ error: 'Not connected to WhatsApp' });
  }
  try {
    const { chatId, pin } = req.body;
    const chat = await client.getChatById(chatId);
    await chat.pin(pin);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/message/react', async (req, res) => {
  if (!isConnected) {
    return res.status(400).json({ error: 'Not connected to WhatsApp' });
  }
  try {
    const { messageId, reaction } = req.body;
    const msg = await client.getMessageById(messageId);
    await msg.react(reaction);
    res.json({ success: true });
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
  
  socket.on('typing', (data) => {
    // Broadcast typing indicator to other clients
    socket.broadcast.emit('typing', data);
  });
  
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
