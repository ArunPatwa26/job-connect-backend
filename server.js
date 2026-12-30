import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import dotenv from 'dotenv';
import http from 'http';
import path from 'path';
import { Server } from 'socket.io';
import cloudinary from './config/cloudinary.js';
import userRoutes from './routes/userRoutes.js';
import jobRoutes from './routes/jobRoutes.js';
import jobApplicants from './routes/applicantsRoutes.js';
import jobPost from './routes/postRoutes.js';
import chatRoutes from './routes/chatRoutes.js';

dotenv.config();

const app = express();
const server = http.createServer(app);

// ── Socket.IO ────────────────────────────────────────────────
const io = new Server(server, {
  cors: {
    origin: process.env.CLIENT_URL || '*',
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
// ✅ Allow large JSON & form payloads
app.use(express.json({ limit: '250mb' }));
app.use(express.urlencoded({ limit: '250mb', extended: true }));

// ✅ CORS
app.use(cors());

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
    server.listen(3000, () => console.log('🚀 Server running on port 3000'));
  })
  .catch((err) => console.log('❌ MongoDB connection error:', err));