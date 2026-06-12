import express from 'express';
import cors from 'cors';
import axios from 'axios';
import multer from 'multer';
import { MongoClient, ObjectId } from 'mongodb';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { connectDB, getDB } from './db.js';

const app = express();
app.use(cors());
app.use(express.json());

const upload = multer({ storage: multer.memoryStorage() });

const API_KEY = process.env.GEMINI_API_KEY;

await connectDB();
const chatsCol = () => getDB().collection('chats');

/* =========================
   GET ALL CHATS
========================= */
app.get('/chats', async (req, res) => {
  const chats = await chatsCol()
    .find({}, { projection: { name: 1, createdAt: 1 } })
    .sort({ createdAt: -1 })
    .toArray();
  res.json(chats);
});

/* =========================
   CREATE NEW CHAT
========================= */
app.post('/chats', async (req, res) => {
  const { name } = req.body;
  const result = await chatsCol().insertOne({
    name: name || 'New Chat',
    history: [],
    document: '',
    messages: [],
    createdAt: new Date()
  });
  res.json({ _id: result.insertedId, name: name || 'New Chat', messages: [] });
});

/* =========================
   GET SINGLE CHAT
========================= */
app.get('/chats/:id', async (req, res) => {
  const chat = await chatsCol().findOne({ _id: new ObjectId(req.params.id) });
  if (!chat) return res.status(404).json({ message: 'Chat not found' });
  res.json(chat);
});

/* =========================
   FILE UPLOAD
========================= */
app.post('/upload', upload.single('file'), async (req, res) => {
  const { chatId } = req.body;
  const file = req.file;

  if (!chatId) return res.json({ message: 'chatId required' });
  if (!file) return res.json({ message: 'No file uploaded' });

  try {
    let extractedText = '';

    if (file.mimetype === 'text/plain') {
      extractedText = file.buffer.toString();
    } else if (file.mimetype === 'application/pdf' || file.originalname.toLowerCase().endsWith('.pdf')) {
      const pdf = await getDocument({ data: new Uint8Array(file.buffer) }).promise;
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        extractedText += content.items.map(item => item.str).join(' ') + '\n';
      }
      extractedText = extractedText.trim();
    } else {
      return res.json({ message: 'Unsupported file type. Upload a .pdf or .txt' });
    }

    if (!extractedText) {
      return res.json({ message: 'PDF appears to be empty or scanned (no extractable text)' });
    }

    await chatsCol().updateOne(
      { _id: new ObjectId(chatId) },
      { $set: { document: extractedText } }
    );

    res.json({ message: 'File processed successfully', length: extractedText.length });

  } catch (error) {
    console.error('UPLOAD ERROR:', error);
    res.json({ message: 'Error processing file: ' + error.message });
  }
});

/* =========================
   CHAT
========================= */
app.post('/chat', async (req, res) => {
  const { message, chatId } = req.body;

  if (!chatId) return res.json({ reply: 'chatId required' });
  if (!message) return res.json({ reply: 'Message required' });

  let chat;
  try {
    chat = await chatsCol().findOne({ _id: new ObjectId(chatId) });
  } catch {
    return res.json({ reply: 'Invalid chatId format' });
  }
  if (!chat) return res.json({ reply: 'Chat not found' });

  console.log('Chat found. Document length:', chat.document?.length || 0);

  const finalPrompt = chat.document
    ? `You are given a document below.\n\nDOCUMENT:\n${chat.document.slice(0, 12000)}\n\nINSTRUCTION:\nAnswer the user's question using ONLY the document.\n\nUser Question:\n${message}`
    : message;

  try {
    const response = await axios.post(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${API_KEY}`,
      {
        contents: [
          ...chat.history,
          { role: 'user', parts: [{ text: finalPrompt }] }
        ]
      }
    );

    const aiReply = response.data?.candidates?.[0]?.content?.parts?.[0]?.text || 'No response';

    const newHistory = [
      ...chat.history,
      { role: 'user', parts: [{ text: finalPrompt }] },
      { role: 'model', parts: [{ text: aiReply }] }
    ].slice(-20);

    await chatsCol().updateOne(
      { _id: new ObjectId(chatId) },
      {
        $set: { history: newHistory },
        $push: {
          messages: {
            $each: [
              { sender: 'user', text: message },
              { sender: 'ai', text: aiReply }
            ]
          }
        }
      }
    );

    res.json({ reply: aiReply });

  } catch (error) {
    console.error('AI ERROR:', error.response?.data || error.message);
    res.json({ reply: 'Error from AI' });
  }
});

app.listen(5000, () => console.log('Server running on port 5000'));