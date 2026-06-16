# WhatsApp Web Clone

A personal WhatsApp Web clone built with Node.js, Express, and WhatsApp Web.js. This application allows you to connect your WhatsApp account to a web interface and send/receive messages.

## Features

- **QR Code Authentication**: Scan QR code to connect your WhatsApp account
- **Automatic Chat Loading**: Chats load automatically after QR code scan - no further interaction needed
- **Real-time Messaging**: Send and receive messages in real-time using Socket.IO
- **Chat List**: View all your chats with unread message counts
- **Message History**: Load and view message history for each chat
- **Profile Lookup**: Look up WhatsApp profiles by phone number
- **Responsive Design**: Works on desktop and mobile devices
- **WhatsApp-like UI**: Clean interface similar to WhatsApp Web

## Prerequisites

- Node.js (v14 or higher)
- npm or yarn
- WhatsApp account with phone number

## Installation

1. Clone the repository:
```bash
git clone <repository-url>
cd whatsapp-web-clone
```

2. Install dependencies:
```bash
npm install
```

## Usage

1. Start the server:
```bash
npm start
```

2. Open your browser and navigate to:
```
http://localhost:3000
```

3. Scan the QR code:
   - Open WhatsApp on your phone
   - Tap Menu or Settings
   - Select "Linked Devices"
   - Tap "Link a Device"
   - Point your phone camera to the QR code on your screen

4. Once connected, you can:
   - View your chat list
   - Select a chat to view messages
   - Send messages to any contact
   - Use Profile Lookup to find WhatsApp profiles by phone number

## API Endpoints

- `GET /api/status` - Check connection status
- `GET /api/qr` - Get QR code for authentication
- `GET /api/chats` - Get list of all chats
- `GET /api/chats/:chatId/messages` - Get messages for a specific chat
- `POST /api/send` - Send a message to a chat
- `GET /api/profile/:number` - Get profile information for a phone number

## Project Structure

```
whatsapp-web-clone/
├── public/
│   ├── index.html    # Frontend HTML
│   ├── app.js        # Frontend JavaScript
│   └── style.css     # Frontend styles
├── server.js         # Express server and WhatsApp client
├── package.json      # Dependencies and scripts
└── README.md         # This file
```

## Dependencies

- **express**: Web framework
- **whatsapp-web.js**: WhatsApp Web API wrapper
- **qrcode**: QR code generation
- **socket.io**: Real-time bidirectional communication
- **cors**: Cross-origin resource sharing

## Notes

- This project uses the WhatsApp Web.js library, which connects to WhatsApp Web protocol
- Your authentication session is saved locally in the `.wwebjs_auth` folder
- The application runs on port 3000 by default (configurable via PORT environment variable)
- Make sure to keep your WhatsApp phone connected to the internet for the connection to remain active

## Troubleshooting

- **QR Code not appearing**: Check the console for errors and ensure all dependencies are installed
- **Connection lost**: Make sure your phone has internet connection and WhatsApp is running
- **Authentication failed**: Try rescanning the QR code or restart the server

## Disclaimer

This project is for personal use only. Please respect WhatsApp's Terms of Service and use responsibly.

## License

MIT License
