const socket = io();

// DOM Elements
const statusIndicator = document.getElementById('status');
const statusDot = statusIndicator.querySelector('.status-dot');
const statusText = statusIndicator.querySelector('.status-text');
const qrSection = document.getElementById('qr-section');
const qrCode = document.getElementById('qr-code');
const chatInterface = document.getElementById('chat-interface');
const chatListContainer = document.getElementById('chat-list-container');
const refreshChatsBtn = document.getElementById('refresh-chats');
const noChatSelected = document.getElementById('no-chat-selected');
const chatView = document.getElementById('chat-view');
const chatTitle = document.getElementById('chat-title');
const closeChatBtn = document.getElementById('close-chat');
const messagesContainer = document.getElementById('messages-container');
const messageInput = document.getElementById('message-input');
const sendMessageBtn = document.getElementById('send-message');
const toggleProfileBtn = document.getElementById('toggle-profile');
const profileSection = document.getElementById('profile-section');
const phoneInput = document.getElementById('phone-input');
const lookupProfileBtn = document.getElementById('lookup-profile');
const profileResult = document.getElementById('profile-result');
const profileName = document.getElementById('profile-name');
const profileNumber = document.getElementById('profile-number');
const profilePicture = document.getElementById('profile-picture');

let currentChatId = null;
let chats = [];

// Socket Events
socket.on('qr', (qr) => {
  console.log('QR Code received');
  qrCode.innerHTML = `<img src="${qr}" alt="QR Code" />`;
  updateStatus('Scan QR code with WhatsApp', 'connecting');
});

socket.on('authenticating', (msg) => {
  console.log('Authenticating:', msg);
  updateStatus(msg, 'connecting');
  qrCode.innerHTML = `<div class="loading">${msg}</div>`;
});

socket.on('ready', () => {
  console.log('Connected to WhatsApp');
  updateStatus('Connected', 'connected');
  qrSection.classList.add('hidden');
  chatInterface.classList.remove('hidden');
  // Load chats immediately with loading indicator
  chatListContainer.innerHTML = '<div class="loading">Loading chats...</div>';
  loadChats();
});

socket.on('auth_failure', (msg) => {
  console.error('Auth failure:', msg);
  updateStatus('Authentication failed', 'disconnected');
  qrCode.innerHTML = `<div class="error">Authentication failed: ${msg}</div>`;
});

socket.on('disconnected', (reason) => {
  console.log('Disconnected:', reason);
  updateStatus('Disconnected', 'disconnected');
  qrSection.classList.remove('hidden');
  chatInterface.classList.add('hidden');
});

socket.on('message', (msg) => {
  console.log('New message received:', msg);
  if (currentChatId === msg.from || currentChatId === msg.to) {
    addMessageToUI(msg);
  }
  loadChats(); // Refresh chat list to show new messages
});

// Functions
function updateStatus(text, status) {
  statusText.textContent = text;
  statusDot.className = 'status-dot';
  if (status === 'connected') {
    statusDot.classList.add('connected');
  } else if (status === 'disconnected') {
    statusDot.classList.add('disconnected');
  }
}

async function loadChats() {
  try {
    const response = await fetch('/api/chats');
    const data = await response.json();
    
    if (data.chats) {
      chats = data.chats;
      renderChatList(chats);
    }
  } catch (error) {
    console.error('Error loading chats:', error);
    chatListContainer.innerHTML = '<div class="error">Failed to load chats</div>';
  }
}

function renderChatList(chatsData) {
  chatListContainer.innerHTML = '';
  
  if (chatsData.length === 0) {
    chatListContainer.innerHTML = '<div class="loading">No chats found</div>';
    return;
  }
  
  chatsData.forEach(chat => {
    const chatItem = document.createElement('div');
    chatItem.className = `chat-item ${chat.unreadCount > 0 ? 'unread' : ''}`;
    chatItem.dataset.chatId = chat.id;
    
    const name = chat.name || chat.id.split('@')[0];
    const time = chat.timestamp ? new Date(chat.timestamp * 1000).toLocaleTimeString() : '';
    
    chatItem.innerHTML = `
      <div class="chat-item-name">${name}</div>
      <div class="chat-item-info">
        <span>${chat.isGroup ? '👥 Group' : '👤 Personal'}</span>
        <span>${time}</span>
      </div>
      ${chat.unreadCount > 0 ? `<span class="unread-badge">${chat.unreadCount}</span>` : ''}
    `;
    
    chatItem.addEventListener('click', () => selectChat(chat));
    chatListContainer.appendChild(chatItem);
  });
}

async function selectChat(chat) {
  currentChatId = chat.id;
  
  // Update active state in UI
  document.querySelectorAll('.chat-item').forEach(item => {
    item.classList.remove('active');
    if (item.dataset.chatId === chat.id) {
      item.classList.add('active');
    }
  });
  
  // Show chat view
  noChatSelected.classList.add('hidden');
  chatView.classList.remove('hidden');
  
  const name = chat.name || chat.id.split('@')[0];
  chatTitle.textContent = name;
  
  // Load messages
  await loadMessages(chat.id);
}

async function loadMessages(chatId) {
  try {
    messagesContainer.innerHTML = '<div class="loading">Loading messages...</div>';
    
    const response = await fetch(`/api/chats/${chatId}/messages`);
    const data = await response.json();
    
    if (data.messages) {
      messagesContainer.innerHTML = '';
      data.messages.forEach(msg => {
        addMessageToUI(msg);
      });
      messagesContainer.scrollTop = messagesContainer.scrollHeight;
    }
  } catch (error) {
    console.error('Error loading messages:', error);
    messagesContainer.innerHTML = '<div class="error">Failed to load messages</div>';
  }
}

function addMessageToUI(msg) {
  const messageDiv = document.createElement('div');
  messageDiv.className = `message ${msg.fromMe ? 'sent' : 'received'}`;
  
  const time = new Date(msg.timestamp * 1000).toLocaleTimeString();
  
  messageDiv.innerHTML = `
    <div class="message-text">${escapeHtml(msg.body || '📎 Media/File')}</div>
    <div class="message-time">${time}</div>
  `;
  
  messagesContainer.appendChild(messageDiv);
  messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

async function lookupProfile() {
  const phoneNumber = phoneInput.value.trim();
  
  if (!phoneNumber) {
    alert('Please enter a phone number');
    return;
  }
  
  try {
    lookupProfileBtn.disabled = true;
    lookupProfileBtn.textContent = 'Looking up...';
    profileResult.classList.add('hidden');
    
    const response = await fetch(`/api/profile/${phoneNumber}`);
    const data = await response.json();
    
    if (data.success) {
      profileName.textContent = data.name || 'Unknown';
      profileNumber.textContent = '+' + data.number;
      
      if (data.pictureUrl) {
        profilePicture.innerHTML = `<img src="${data.pictureUrl}" alt="Profile Picture" />`;
      } else {
        profilePicture.innerHTML = `
          <svg width="80" height="80" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1">
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
            <circle cx="12" cy="7" r="4"></circle>
          </svg>
        `;
      }
      
      profileResult.classList.remove('hidden');
    } else {
      alert('Failed to lookup profile: ' + data.error);
    }
  } catch (error) {
    console.error('Error looking up profile:', error);
    alert('Failed to lookup profile');
  } finally {
    lookupProfileBtn.disabled = false;
    lookupProfileBtn.textContent = 'Lookup Profile';
  }
}

async function sendMessage() {
  const message = messageInput.value.trim();
  
  if (!message || !currentChatId) {
    return;
  }
  
  try {
    sendMessageBtn.disabled = true;
    
    const response = await fetch('/api/send', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        chatId: currentChatId,
        message: message
      })
    });
    
    const data = await response.json();
    
    if (data.success) {
      messageInput.value = '';
      // Add message to UI immediately
      addMessageToUI({
        fromMe: true,
        body: message,
        timestamp: Math.floor(Date.now() / 1000)
      });
    } else {
      alert('Failed to send message: ' + data.error);
    }
  } catch (error) {
    console.error('Error sending message:', error);
    alert('Failed to send message');
  } finally {
    sendMessageBtn.disabled = false;
  }
}

// Event Listeners
refreshChatsBtn.addEventListener('click', loadChats);

toggleProfileBtn.addEventListener('click', () => {
  profileSection.classList.toggle('hidden');
  qrSection.classList.add('hidden');
  chatInterface.classList.add('hidden');
});

lookupProfileBtn.addEventListener('click', lookupProfile);

phoneInput.addEventListener('keypress', (e) => {
  if (e.key === 'Enter') {
    lookupProfile();
  }
});

closeChatBtn.addEventListener('click', () => {
  currentChatId = null;
  chatView.classList.add('hidden');
  noChatSelected.classList.remove('hidden');
  document.querySelectorAll('.chat-item').forEach(item => {
    item.classList.remove('active');
  });
});

sendMessageBtn.addEventListener('click', sendMessage);

messageInput.addEventListener('keypress', (e) => {
  if (e.key === 'Enter') {
    sendMessage();
  }
});

// Check initial status
fetch('/api/status')
  .then(response => response.json())
  .then(data => {
    if (data.connected) {
      updateStatus('Connected', 'connected');
      qrSection.classList.add('hidden');
      chatInterface.classList.remove('hidden');
      loadChats();
    } else if (data.qrAvailable) {
      fetch('/api/qr')
        .then(response => response.json())
        .then(qrData => {
          if (qrData.qr) {
            qrCode.innerHTML = `<img src="${qrData.qr}" alt="QR Code" />`;
            updateStatus('Waiting for QR scan', 'connecting');
          }
        });
    }
  })
  .catch(error => {
    console.error('Error checking status:', error);
  });
