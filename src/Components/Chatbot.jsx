import { useState, useRef, useEffect } from 'react';
import './Chatbot.css';

const API = 'http://localhost:5000';

function Chatbot() {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [fileReady, setFileReady] = useState(false);
  const [chats, setChats] = useState([]);
  const [currentChatId, setCurrentChatId] = useState(null);
  const [messages, setMessages] = useState([]);

  const bottomRef = useRef(null);

  // Load sidebar chat list on mount
  useEffect(() => {
    fetch(`${API}/chats`)
      .then(r => r.json())
      .then(data => {
        setChats(data);
        if (data.length > 0) loadChat(data[0]._id);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  /* =========================
     LOAD CHAT ON CLICK
  ========================= */
  const loadChat = async (id) => {
    setCurrentChatId(id);
    setMessages([]);
    setFileReady(false);
    try {
      const res = await fetch(`${API}/chats/${id}`);
      const data = await res.json();
      setMessages(data.messages || []);
      setFileReady(!!data.document);
    } catch {
      setMessages([]);
    }
  };

  /* =========================
     NEW CHAT
  ========================= */
  const createNewChat = async () => {
    const name = `Chat ${chats.length + 1}`;
    const res = await fetch(`${API}/chats`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name })
    });
    const newChat = await res.json();
    setChats(prev => [newChat, ...prev]);
    setCurrentChatId(newChat._id);
    setMessages([]);
    setFileReady(false);
  };

  /* =========================
     FILE UPLOAD
  ========================= */
  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file || !currentChatId) return;

    setFileReady(false);
    const formData = new FormData();
    formData.append('file', file);
    formData.append('chatId', currentChatId);

    try {
      const res = await fetch(`${API}/upload`, { method: 'POST', body: formData });
      const data = await res.json();

      if (data.message === 'File processed successfully' && data.length > 0) {
        setFileReady(true);
        alert(`File uploaded! (${data.length} characters extracted)`);
      } else {
        alert(data.message || 'Upload failed');
      }
    } catch (err) {
      alert('Upload failed: ' + err.message);
    }
  };

  /* =========================
     SEND MESSAGE
  ========================= */
  const handleSend = async () => {
    if (!input.trim() || loading || !currentChatId) return;

    const userText = input.trim();
    setInput('');
    setLoading(true);
    setMessages(prev => [...prev, { sender: 'user', text: userText }]);

    try {
      const res = await fetch(`${API}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: userText, chatId: currentChatId }),
      });
      const data = await res.json();
      setMessages(prev => [...prev, { sender: 'ai', text: data.reply }]);
    } catch {
      setMessages(prev => [...prev, { sender: 'ai', text: 'Error connecting to server' }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app-container">

      {/* Sidebar */}
      <div className="sidebar">
        {chats.map(chat => (
          <div
            key={chat._id}
            className={`chat-tab ${chat._id === currentChatId ? 'active' : ''}`}
            onClick={() => loadChat(chat._id)}
          >
            {chat.name}
          </div>
        ))}
        <button className="new-chat-btn" onClick={createNewChat}>+ New Chat</button>
      </div>

      {/* Chat Area */}
      <div className="chat-container">
        <div className="chat-header">✦ NoteBook LLM</div>

        <div className="chat-area">
          {messages.length === 0 && (
            <p className="placeholder-text">Upload a file and ask questions</p>
          )}

          {messages.map((msg, i) => (
            <div key={i} className={`message-row ${msg.sender}`}>
              <div className={`bubble ${msg.sender}`}>{msg.text}</div>
            </div>
          ))}

          {loading && (
            <div className="message-row ai">
              <div className="bubble typing">Typing...</div>
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Input */}
        <div className="input-container">
          <label className="file-label" title="Upload a file">
            Doc
            <input type="file" onChange={handleFileUpload} hidden />
          </label>
          <input
            type="text"
            className="input-field"
            value={input}
            placeholder={fileReady ? 'Ask about your document...' : 'Upload a file first'}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            disabled={loading}
          />
          <button className="send-button" onClick={handleSend} disabled={loading || !input.trim()}>
            ➤
          </button>
        </div>
      </div>
    </div>
  );
}

export default Chatbot;