import 'dotenv/config'; // must stay the first line
import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import http from 'http';
import path from 'path';
import { Server } from 'socket.io';
import cloudinary from './config/cloudinary.js';
import userRoutes from './routes/userRoutes.js';
import jobRoutes from './routes/jobRoutes.js';
import jobApplicants from './routes/applicantsRoutes.js';
import jobPost from './routes/postRoutes.js';
import chatRoutes from './routes/chatRoutes.js';

const app = express();
const server = http.createServer(app);

// Your frontend address (no trailing slash). Set CLIENT_URL in .env
const CLIENT_URL = process.env.CLIENT_URL?.replace(/\/$/, '') || '*';

// ── Socket.IO ────────────────────────────────────────────────
const io = new Server(server, {
  cors: {
    origin: CLIENT_URL,
    methods: ['GET', 'POST'],
  },
});

// Track online users: userId -> socketId
const onlineUsers = new Map();

io.on('connection', (socket) => {
  console.log('🔌 Socket connected:', socket.id);

  // User registers their userId
  socket.on('register', (userId) => {
    if (!userId) return;
    socket.userId = userId;
    onlineUsers.set(userId, socket.id);
    io.emit('onlineUsers', Array.from(onlineUsers.keys()));
  });

  // Join a conversation room
  socket.on('joinConversation', (conversationId) => {
    if (conversationId) socket.join(conversationId);
  });

  socket.on('leaveConversation', (conversationId) => {
    if (conversationId) socket.leave(conversationId);
  });

  // Typing indicator
  socket.on('typing', ({ conversationId, userId, isTyping }) => {
    if (!conversationId || !userId) return;
    socket.to(conversationId).emit('typing', {
      conversationId,
      userId,
      isTyping,
    });
  });

  // Real-time message broadcast (sent after REST save or directly)
  socket.on('sendMessage', (payload) => {
    // payload: { conversationId, message }
    if (payload?.conversationId && payload?.message) {
      io.to(payload.conversationId).emit('newMessage', payload.message);
    }
  });

  // Mark read via socket
  socket.on('markRead', ({ conversationId, userId }) => {
    if (conversationId && userId) {
      io.to(conversationId).emit('messagesRead', { conversationId, userId });
    }
  });

  socket.on('disconnect', () => {
    if (socket.userId) {
      onlineUsers.delete(socket.userId);
      io.emit('onlineUsers', Array.from(onlineUsers.keys()));
    }
    console.log('🔌 Socket disconnected:', socket.id);
  });
});

// ── Middleware ───────────────────────────────────────────────
// Small limit for text data. File uploads go through multer, not this.
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ limit: '2mb', extended: true }));

// ✅ CORS
app.use(cors({ origin: CLIENT_URL }));

// ✅ Static files (resumes)
app.use('/resumes', express.static(path.join('uploads', 'resumes')));

// ✅ Routes
app.get('/', (req, res) => {
  res.send('Welcome to Job Portal Backend 🚀');
});

app.use('/api/users', userRoutes);
app.use('/api/job', jobRoutes);
app.use('/api/jobapply', jobApplicants);
app.use('/api/jobpost', jobPost);

// ── NEW: Chat routes ─────────────────────────────────────────
app.use('/api/chat', chatRoutes);

// Return errors (wrong file type, file too big) as readable JSON
app.use((err, req, res, next) => {
  console.error(err);
  if (res.headersSent) return next(err);
  const status = err.status || (err.name === 'MulterError' ? 400 : 500);
  res.status(status).json({ error: err.message || 'Something went wrong' });
});

// ✅ Optional: Cloudinary connection check
async function testCloudinary() {
  try {
    await cloudinary.api.resources({ max_results: 1 });
    console.log('✅ Cloudinary connected');
  } catch (error) {
    console.error('❌ Cloudinary connection failed:', error.message);
  }
}

// ✅ Connect to MongoDB and start server
mongoose
  .connect(process.env.MONGO_URI)
  .then(async () => {
    console.log('✅ MongoDB connected');
    await testCloudinary();
    const PORT = process.env.PORT || 3000;
    server.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));
  })
  .catch((err) => console.log('❌ MongoDB connection error:', err));