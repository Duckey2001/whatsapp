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
const searchChatsInput = document.getElementById('search-chats');
const searchMessagesInput = document.getElementById('search-messages');
const noChatSelected = document.getElementById('no-chat-selected');
const chatView = document.getElementById('chat-view');
const chatTitle = document.getElementById('chat-title');
const closeChatBtn = document.getElementById('close-chat');
const messagesContainer = document.getElementById('messages-container');
const messageInput = document.getElementById('message-input');
const sendMessageBtn = document.getElementById('send-message');
const fileInput = document.getElementById('file-input');
const attachFileBtn = document.getElementById('attach-file');
const toggleProfileBtn = document.getElementById('toggle-profile');
const profileSection = document.getElementById('profile-section');
const phoneInput = document.getElementById('phone-input');
const lookupProfileBtn = document.getElementById('lookup-profile');
const profileResult = document.getElementById('profile-result');
const profileName = document.getElementById('profile-name');
const profileNumber = document.getElementById('profile-number');
const profilePicture = document.getElementById('profile-picture');
const toggleDarkModeBtn = document.getElementById('toggle-dark-mode');
const toggleContactsBtn = document.getElementById('toggle-contacts');
const contactsSection = document.getElementById('contacts-section');
const contactsList = document.getElementById('contacts-list');
const reactionPicker = document.getElementById('reaction-picker');
const typingIndicator = document.getElementById('typing-indicator');
const exportChatBtn = document.getElementById('export-chat');
const chatActionsMenu = document.getElementById('chat-actions-menu');
const archiveChatBtn = document.getElementById('archive-chat');
const deleteChatBtn = document.getElementById('delete-chat');
const pinChatBtn = document.getElementById('pin-chat');
const saveContactBtn = document.getElementById('save-contact');
const closeActionsBtn = document.getElementById('close-actions');

let currentChatId = null;
let chats = [];
let uploadedFile = null;
let allMessages = [];
let lastMessageDate = null;
let messageElements = new Map(); // Store message DOM elements by ID
let selectedChatForActions = null;
let contacts = [];
let messageToReact = null;
let typingTimeout = null;

// Dark mode functionality
function toggleDarkMode() {
  document.body.classList.toggle('dark-mode');
  const isDarkMode = document.body.classList.contains('dark-mode');
  localStorage.setItem('darkMode', isDarkMode);
  toggleDarkModeBtn.textContent = isDarkMode ? '☀️' : '🌙';
}

function loadDarkModePreference() {
  const savedDarkMode = localStorage.getItem('darkMode');
  if (savedDarkMode === 'true') {
    document.body.classList.add('dark-mode');
    toggleDarkModeBtn.textContent = '☀️';
  }
}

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
  window.loadChats();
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
  } else {
    // Show notification for new message from other chat
    const chat = chats.find(c => c.id === msg.from);
    const senderName = chat ? (chat.name || chat.id.split('@')[0]) : msg.from.split('@')[0];
    showNotification('New Message', `${senderName}: ${msg.body || 'Media'}`, msg.from);
  }
  loadChats(); // Refresh chat list to show new messages
});

socket.on('message_ack', (data) => {
  console.log('Message acknowledgment:', data);
  updateMessageAck(data.messageId, data.ack);
});

socket.on('typing', (data) => {
  console.log('Typing indicator:', data);
  if (data.chatId === currentChatId) {
    showTypingIndicator();
  }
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

window.loadChats = async function() {
  try {
    const response = await fetch('/api/chats');
    const data = await response.json();
    
    if (data.chats) {
      chats = data.chats;
      renderChatList(chats);
    } else if (data.error) {
      chatListContainer.innerHTML = `<div class="error">
        <p>Failed to load chats</p>
        <p class="error-detail">${data.error}</p>
        <button class="btn-retry" onclick="loadChats()">Retry</button>
      </div>`;
    }
  } catch (error) {
    console.error('Error loading chats:', error);
    chatListContainer.innerHTML = `<div class="error">
      <p>Failed to load chats</p>
      <p class="error-detail">Network error or server not responding</p>
      <button class="btn-retry" onclick="loadChats()">Retry</button>
    </div>`;
  }
};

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
      <div class="chat-item-content">
        <div class="chat-item-header">
          <div class="chat-item-name">${name}</div>
          <div class="chat-item-status ${chat.isOnline ? 'online' : 'offline'}"></div>
        </div>
        <div class="chat-item-info">
          <span>${chat.isGroup ? '👥 Group' : '👤 Personal'}</span>
          <span>${time}</span>
        </div>
        ${chat.unreadCount > 0 ? `<span class="unread-badge">${chat.unreadCount}</span>` : ''}
      </div>
      <button class="chat-item-actions" data-chat-id="${chat.id}">⋮</button>
    `;
    
    chatItem.addEventListener('click', (e) => {
      if (!e.target.classList.contains('chat-item-actions')) {
        selectChat(chat);
      }
    });
    
    const actionsBtn = chatItem.querySelector('.chat-item-actions');
    actionsBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      showChatActions(chat, actionsBtn);
    });
    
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

window.selectChatById = async function(chatId) {
  const chat = chats.find(c => c.id === chatId);
  if (chat) {
    await selectChat(chat);
  }
};

async function loadMessages(chatId) {
  try {
    messagesContainer.innerHTML = '<div class="loading">Loading messages...</div>';
    lastMessageDate = null; // Reset date tracking for new chat
    messageElements.clear(); // Clear message elements for new chat
    
    const response = await fetch(`/api/chats/${chatId}/messages`);
    const data = await response.json();
    
    if (data.messages) {
      allMessages = data.messages;
      messagesContainer.innerHTML = '';
      data.messages.forEach(msg => {
        addMessageToUI(msg);
      });
      messagesContainer.scrollTop = messagesContainer.scrollHeight;
    } else if (data.error) {
      messagesContainer.innerHTML = `<div class="error">
        <p>Failed to load messages</p>
        <p class="error-detail">${data.error}</p>
        <button class="btn-retry" onclick="selectChatById('${chatId}')">Retry</button>
      </div>`;
    }
  } catch (error) {
    console.error('Error loading messages:', error);
    messagesContainer.innerHTML = `<div class="error">
      <p>Failed to load messages</p>
      <p class="error-detail">Network error or server not responding</p>
      <button class="btn-retry" onclick="selectChatById('${chatId}')">Retry</button>
    </div>`;
  }
}

function addMessageToUI(msg) {
  const messageDate = new Date(msg.timestamp * 1000).toDateString();
  
  // Add date separator if this is a new date
  if (lastMessageDate !== messageDate) {
    const dateSeparator = document.createElement('div');
    dateSeparator.className = 'date-separator';
    dateSeparator.textContent = formatMessageDate(msg.timestamp);
    messagesContainer.appendChild(dateSeparator);
    lastMessageDate = messageDate;
  }
  
  const messageDiv = document.createElement('div');
  messageDiv.className = `message ${msg.fromMe ? 'sent' : 'received'}`;
  messageDiv.dataset.messageId = msg.id || '';
  
  const time = formatMessageTime(msg.timestamp);
  
  let content = '';
  if (msg.hasMedia) {
    if (msg.mediaType && msg.mediaType.startsWith('image/')) {
      content = `<div class="message-media"><img src="${msg.body}" alt="Image" /></div>`;
    } else if (msg.mediaType && msg.mediaType.startsWith('video/')) {
      content = `<div class="message-media"><video controls><source src="${msg.body}" type="${msg.mediaType}" /></video></div>`;
    } else {
      content = `<div class="message-media">📎 ${escapeHtml(msg.body)}</div>`;
    }
  } else {
    content = `<div class="message-text">${escapeHtml(msg.body || '📎 Media/File')}</div>`;
  }
  
  const ackIcon = getAckIcon(msg.ack);
  
  messageDiv.innerHTML = `
    ${content}
    <div class="message-time">
      ${time}
      ${msg.fromMe ? `<span class="message-ack">${ackIcon}</span>` : ''}
      <button class="btn-react" data-message-id="${msg.id || ''}">😊</button>
    </div>
  `;
  
  messagesContainer.appendChild(messageDiv);
  
  // Store message element for updates
  if (msg.id) {
    messageElements.set(msg.id, messageDiv);
  }
  
  // Add reaction button event listener
  const reactBtn = messageDiv.querySelector('.btn-react');
  if (reactBtn && msg.id) {
    reactBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      showReactionPicker(msg.id, reactBtn);
    });
  }
  
  messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

function getAckIcon(ack) {
  // ack: 0 = sent (single gray tick), 1 = delivered (double gray tick), 2 = read (double blue tick), 3 = played
  switch (ack) {
    case 0:
      return '✓';
    case 1:
      return '✓✓';
    case 2:
      return '✓✓';
    case 3:
      return '✓✓';
    default:
      return '';
  }
}

function updateMessageAck(messageId, ack) {
  const messageElement = messageElements.get(messageId);
  if (messageElement) {
    const ackElement = messageElement.querySelector('.message-ack');
    if (ackElement) {
      ackElement.textContent = getAckIcon(ack);
      if (ack >= 2) {
        ackElement.classList.add('read');
      }
    }
  }
}

function showChatActions(chat, button) {
  selectedChatForActions = chat;
  const rect = button.getBoundingClientRect();
  chatActionsMenu.style.top = `${rect.bottom + 5}px`;
  chatActionsMenu.style.right = `${window.innerWidth - rect.right}px`;
  chatActionsMenu.classList.remove('hidden');
}

function hideChatActions() {
  chatActionsMenu.classList.add('hidden');
  selectedChatForActions = null;
}

async function archiveChat() {
  if (!selectedChatForActions) return;
  
  try {
    const response = await fetch('/api/chat/archive', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chatId: selectedChatForActions.id })
    });
    const data = await response.json();
    
    if (data.success) {
      hideChatActions();
      window.loadChats();
    } else {
      alert('Failed to archive chat: ' + data.error);
    }
  } catch (error) {
    console.error('Error archiving chat:', error);
    alert('Failed to archive chat');
  }
}

async function deleteChat() {
  if (!selectedChatForActions) return;
  
  if (!confirm('Are you sure you want to delete this chat?')) return;
  
  try {
    const response = await fetch('/api/chat/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chatId: selectedChatForActions.id })
    });
    const data = await response.json();
    
    if (data.success) {
      hideChatActions();
      if (currentChatId === selectedChatForActions.id) {
        currentChatId = null;
        chatView.classList.add('hidden');
        noChatSelected.classList.remove('hidden');
      }
      window.loadChats();
    } else {
      alert('Failed to delete chat: ' + data.error);
    }
  } catch (error) {
    console.error('Error deleting chat:', error);
    alert('Failed to delete chat');
  }
}

async function pinChat() {
  if (!selectedChatForActions) return;
  
  try {
    const response = await fetch('/api/chat/pin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chatId: selectedChatForActions.id, pin: true })
    });
    const data = await response.json();
    
    if (data.success) {
      hideChatActions();
      window.loadChats();
    } else {
      alert('Failed to pin chat: ' + data.error);
    }
  } catch (error) {
    console.error('Error pinning chat:', error);
    alert('Failed to pin chat');
  }
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function formatMessageDate(timestamp) {
  const date = new Date(timestamp * 1000);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  
  if (date.toDateString() === today.toDateString()) {
    return 'Today';
  } else if (date.toDateString() === yesterday.toDateString()) {
    return 'Yesterday';
  } else {
    return date.toLocaleDateString('en-US', { 
      weekday: 'long', 
      year: 'numeric', 
      month: 'long', 
      day: 'numeric' 
    });
  }
}

function formatMessageTime(timestamp) {
  const date = new Date(timestamp * 1000);
  return date.toLocaleTimeString('en-US', { 
    hour: 'numeric', 
    minute: '2-digit',
    hour12: true 
  });
}

function searchChats(query) {
  const filtered = chats.filter(chat => {
    const name = chat.name || chat.id.split('@')[0];
    return name.toLowerCase().includes(query.toLowerCase());
  });
  renderChatList(filtered);
}

function searchMessages(query) {
  if (!query) {
    messagesContainer.innerHTML = '';
    allMessages.forEach(msg => {
      addMessageToUI(msg);
    });
    return;
  }
  
  const filtered = allMessages.filter(msg => {
    return msg.body && msg.body.toLowerCase().includes(query.toLowerCase());
  });
  
  messagesContainer.innerHTML = '';
  filtered.forEach(msg => {
    addMessageToUI(msg);
  });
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
  
  if (!currentChatId) {
    alert('Please select a chat first');
    return;
  }
  
  if (!message && !uploadedFile) {
    return;
  }
  
  try {
    sendMessageBtn.disabled = true;
    
    if (uploadedFile) {
      // Send media message
      const response = await fetch('/api/send-media', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          chatId: currentChatId,
          filename: uploadedFile.filename,
          caption: message
        })
      });
      
      const data = await response.json();
      
      if (data.success) {
        messageInput.value = '';
        uploadedFile = null;
        attachFileBtn.textContent = '📎';
        attachFileBtn.style.background = '#075e54';
        fileInput.value = '';
        
        // Add media message to UI
        addMessageToUI({
          fromMe: true,
          body: message || uploadedFile.originalname,
          timestamp: Math.floor(Date.now() / 1000),
          hasMedia: true,
          mediaType: uploadedFile.mimetype
        });
      } else {
        alert('Failed to send media: ' + data.error);
      }
    } else {
      // Send text message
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
    }
  } catch (error) {
    console.error('Error sending message:', error);
    alert('Failed to send message: Network error or server not responding');
  } finally {
    sendMessageBtn.disabled = false;
  }
}

// Event Listeners
refreshChatsBtn.addEventListener('click', window.loadChats);

searchChatsInput.addEventListener('input', (e) => {
  searchChats(e.target.value);
});

searchMessagesInput.addEventListener('input', (e) => {
  searchMessages(e.target.value);
});

toggleProfileBtn.addEventListener('click', () => {
  profileSection.classList.toggle('hidden');
  qrSection.classList.add('hidden');
  chatInterface.classList.add('hidden');
});

toggleDarkModeBtn.addEventListener('click', toggleDarkMode);

toggleContactsBtn.addEventListener('click', () => {
  contactsSection.classList.toggle('hidden');
  qrSection.classList.add('hidden');
  chatInterface.classList.add('hidden');
  profileSection.classList.add('hidden');
  loadContacts();
});

archiveChatBtn.addEventListener('click', archiveChat);
deleteChatBtn.addEventListener('click', deleteChat);
pinChatBtn.addEventListener('click', pinChat);
saveContactBtn.addEventListener('click', () => {
  if (selectedChatForActions) {
    saveContact(selectedChatForActions);
    hideChatActions();
  }
});
closeActionsBtn.addEventListener('click', hideChatActions);

// Reaction picker event listeners
document.querySelectorAll('.emoji-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const emoji = btn.dataset.emoji;
    sendReaction(emoji);
  });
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

exportChatBtn.addEventListener('click', exportChatHistory);

sendMessageBtn.addEventListener('click', sendMessage);

attachFileBtn.addEventListener('click', () => {
  fileInput.click();
});

fileInput.addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  
  try {
    const formData = new FormData();
    formData.append('file', file);
    
    const response = await fetch('/api/upload', {
      method: 'POST',
      body: formData
    });
    
    const data = await response.json();
    
    if (data.success) {
      uploadedFile = data;
      attachFileBtn.textContent = '✓';
      attachFileBtn.style.background = '#25d366';
    } else {
      alert('Failed to upload file');
    }
  } catch (error) {
    console.error('Error uploading file:', error);
    alert('Failed to upload file');
  }
});

messageInput.addEventListener('keypress', (e) => {
  if (e.key === 'Enter') {
    sendMessage();
  } else {
    sendTypingIndicator();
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

// Load dark mode preference
loadDarkModePreference();

// Browser Notifications
function requestNotificationPermission() {
  if ('Notification' in window) {
    Notification.requestPermission().then(permission => {
      if (permission === 'granted') {
        console.log('Notification permission granted');
      }
    });
  }
}

function showNotification(title, body, chatId) {
  if ('Notification' in window && Notification.permission === 'granted') {
    const notification = new Notification(title, {
      body: body,
      icon: '/icon.png'
    });
    
    notification.onclick = () => {
      window.focus();
      const chat = chats.find(c => c.id === chatId);
      if (chat) {
        selectChat(chat);
      }
      notification.close();
    };
  }
}

// Request notification permission on page load
requestNotificationPermission();

// Contacts Management
function loadContacts() {
  const savedContacts = localStorage.getItem('contacts');
  if (savedContacts) {
    contacts = JSON.parse(savedContacts);
    renderContacts();
  }
}

function saveContact(chat) {
  const existingContact = contacts.find(c => c.id === chat.id);
  if (!existingContact) {
    contacts.push({
      id: chat.id,
      name: chat.name || chat.id.split('@')[0],
      number: chat.id.split('@')[0],
      isGroup: chat.isGroup
    });
    localStorage.setItem('contacts', JSON.stringify(contacts));
    renderContacts();
  }
}

function removeContact(contactId) {
  contacts = contacts.filter(c => c.id !== contactId);
  localStorage.setItem('contacts', JSON.stringify(contacts));
  renderContacts();
}

function renderContacts() {
  contactsList.innerHTML = '';
  
  if (contacts.length === 0) {
    contactsList.innerHTML = '<div class="no-contacts">No saved contacts</div>';
    return;
  }
  
  contacts.forEach(contact => {
    const contactItem = document.createElement('div');
    contactItem.className = 'contact-item';
    contactItem.innerHTML = `
      <div class="contact-info">
        <div class="contact-name">${contact.name}</div>
        <div class="contact-number">${contact.number}</div>
      </div>
      <button class="btn-remove-contact" data-contact-id="${contact.id}">✕</button>
    `;
    
    contactItem.addEventListener('click', (e) => {
      if (!e.target.classList.contains('btn-remove-contact')) {
        const chat = chats.find(c => c.id === contact.id);
        if (chat) {
          selectChat(chat);
          contactsSection.classList.add('hidden');
          chatInterface.classList.remove('hidden');
        }
      }
    });
    
    const removeBtn = contactItem.querySelector('.btn-remove-contact');
    removeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      removeContact(contact.id);
    });
    
    contactsList.appendChild(contactItem);
  });
}

// Reaction Functions
function showReactionPicker(messageId, button) {
  messageToReact = messageId;
  const rect = button.getBoundingClientRect();
  reactionPicker.style.top = `${rect.top - 50}px`;
  reactionPicker.style.left = `${rect.left}px`;
  reactionPicker.classList.remove('hidden');
}

function hideReactionPicker() {
  reactionPicker.classList.add('hidden');
  messageToReact = null;
}

async function sendReaction(emoji) {
  if (!messageToReact) return;
  
  try {
    const response = await fetch('/api/message/react', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messageId: messageToReact, reaction: emoji })
    });
    const data = await response.json();
    
    if (data.success) {
      hideReactionPicker();
    } else {
      alert('Failed to send reaction: ' + data.error);
    }
  } catch (error) {
    console.error('Error sending reaction:', error);
    alert('Failed to send reaction');
  }
}

function showTypingIndicator() {
  typingIndicator.classList.remove('hidden');
  
  if (typingTimeout) {
    clearTimeout(typingTimeout);
  }
  
  typingTimeout = setTimeout(() => {
    typingIndicator.classList.add('hidden');
  }, 3000);
}

function sendTypingIndicator() {
  if (!currentChatId) return;
  
  socket.emit('typing', { chatId: currentChatId });
}

function exportChatHistory() {
  if (!currentChatId || allMessages.length === 0) {
    alert('No messages to export');
    return;
  }
  
  const chat = chats.find(c => c.id === currentChatId);
  const chatName = chat ? (chat.name || chat.id.split('@')[0]) : 'chat';
  
  const exportData = {
    chatId: currentChatId,
    chatName: chatName,
    exportDate: new Date().toISOString(),
    messageCount: allMessages.length,
    messages: allMessages
  };
  
  const dataStr = JSON.stringify(exportData, null, 2);
  const dataBlob = new Blob([dataStr], { type: 'application/json' });
  const url = URL.createObjectURL(dataBlob);
  
  const link = document.createElement('a');
  link.href = url;
  link.download = `${chatName}_chat_history_${new Date().toISOString().split('T')[0]}.json`;
  link.click();
  
  URL.revokeObjectURL(url);
}
