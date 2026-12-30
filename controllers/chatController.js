import mongoose from "mongoose";
import Conversation from "../modules/conversation.js";
import Message from "../modules/message.js";
import User from "../modules/user.js";
import cloudinary from "../config/cloudinary.js";

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);


export const uploadChatFile = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "No file uploaded" });
    }

    const mime = req.file.mimetype || "";
    const type = mime.startsWith("image/")
      ? "image"
      : mime.startsWith("video/")
      ? "video"
      : "file";

    const isDoc = type === "file";

    // Upload using Cloudinary with the correct resource_type
    const uploaded = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: "job_portal_chat",
          resource_type: isDoc ? "raw" : "auto",
        },
        (error, result) => {
          if (error) reject(error);
          else resolve(result);
        }
      );
      stream.end(req.file.buffer);
    });

    return res.status(201).json({
      url: uploaded.secure_url,
      type,
      name: req.file.originalname,
      size: req.file.size,
      mime: req.file.mimetype,
    });
  } catch (err) {
    console.error("uploadChatFile:", err);
    return res.status(500).json({ message: "File upload failed" });
  }
};

// ==========================================
// 1. CREATE OR GET CONVERSATION
// ==========================================
export const getOrCreateConversation = async (req, res) => {
  try {
    const { userId, recipientId } = req.body;

    if (!userId || !recipientId) {
      return res
        .status(400)
        .json({ message: "userId and recipientId are required" });
    }
    if (userId === recipientId) {
      return res.status(400).json({ message: "Cannot chat with yourself" });
    }
    if (!isValidId(userId) || !isValidId(recipientId)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }

    const [user1, user2] = await Promise.all([
      User.findById(userId).select("_id"),
      User.findById(recipientId).select("_id"),
    ]);
    if (!user1 || !user2) {
      return res.status(404).json({ message: "User not found" });
    }

    let conversation = await Conversation.findOne({
      participants: { $all: [userId, recipientId], $size: 2 },
    });

    if (!conversation) {
      conversation = await Conversation.create({
        participants: [userId, recipientId],
      });
    }

    const populated = await Conversation.findById(conversation._id)
      .populate("participants", "fullName profilePicture headline role")
      .populate("lastMessage");

    return res.json(populated);
  } catch (error) {
    console.error("getOrCreateConversation:", error);
    return res.status(500).json({ message: "Server error" });
  }
};

// ==========================================
// 2. GET ALL CONVERSATIONS
// ==========================================
export const getConversations = async (req, res) => {
  try {
    const { userId } = req.params;

    if (!isValidId(userId)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }

    const conversations = await Conversation.find({ participants: userId })
      .sort({ lastMessageAt: -1 })
      .populate("participants", "fullName profilePicture headline role")
      .populate("lastMessage");

    return res.json(conversations);
  } catch (error) {
    console.error("getConversations:", error);
    return res.status(500).json({ message: "Server error" });
  }
};

// ==========================================
// 3. GET MESSAGES
// ==========================================
export const getMessages = async (req, res) => {
  try {
    const { conversationId } = req.params;

    if (!isValidId(conversationId)) {
      return res.status(400).json({ message: "Invalid conversation ID" });
    }

    const messages = await Message.find({ conversationId })
      .sort({ createdAt: 1 })
      .populate("sender", "fullName profilePicture headline role");

    return res.json(messages);
  } catch (error) {
    console.error("getMessages:", error);
    return res.status(500).json({ message: "Server error" });
  }
};

// ==========================================
// 4. SEND MESSAGE
// ==========================================
export const sendMessage = async (req, res) => {
  try {
    const { conversationId, senderId, text, attachment } = req.body;

    if (!conversationId || !senderId) {
      return res
        .status(400)
        .json({ message: "conversationId and senderId are required" });
    }

    if (!text?.trim() && !attachment?.url) {
      return res
        .status(400)
        .json({ message: "Message text or attachment is required" });
    }

    if (!isValidId(conversationId) || !isValidId(senderId)) {
      return res
        .status(400)
        .json({ message: "Invalid conversation or sender ID" });
    }

    const conversation = await Conversation.findById(conversationId);
    if (!conversation) {
      return res.status(404).json({ message: "Conversation not found" });
    }

    const isParticipant = conversation.participants.some(
      (p) => p.toString() === senderId.toString()
    );
    if (!isParticipant) {
      return res
        .status(403)
        .json({ message: "You are not part of this conversation" });
    }

    const recipient = conversation.participants.find(
      (p) => p.toString() !== senderId.toString()
    );

    const message = await Message.create({
      conversationId,
      sender: senderId,
      text: (text || "").trim(),
      attachment: attachment?.url
        ? {
            url: attachment.url,
            type: attachment.type || "file",
            name: attachment.name || "Attachment",
            size: attachment.size || 0,
            mime: attachment.mime || "",
          }
        : undefined,
      readBy: [senderId],
    });

    if (recipient) {
      const rid = recipient.toString();
      const currentUnread = conversation.unreadCounts?.get(rid) || 0;
      conversation.unreadCounts.set(rid, currentUnread + 1);
    }

    conversation.lastMessage = message._id;
    conversation.lastMessageAt = new Date();
    await conversation.save();

    const populatedMessage = await Message.findById(message._id).populate(
      "sender",
      "fullName profilePicture headline role"
    );

    return res.status(201).json(populatedMessage);
  } catch (error) {
    console.error("sendMessage:", error);
    return res.status(500).json({ message: "Server error" });
  }
};

// ==========================================
// 5. MARK MESSAGES AS READ
// ==========================================
export const markAsRead = async (req, res) => {
  try {
    const { conversationId, userId } = req.body;

    if (!conversationId || !userId) {
      return res
        .status(400)
        .json({ message: "conversationId and userId are required" });
    }
    if (!isValidId(conversationId) || !isValidId(userId)) {
      return res.status(400).json({ message: "Invalid ID" });
    }

    const conversation = await Conversation.findById(conversationId);
    if (!conversation) {
      return res.status(404).json({ message: "Conversation not found" });
    }

    const isParticipant = conversation.participants.some(
      (p) => p.toString() === userId.toString()
    );
    if (!isParticipant) {
      return res
        .status(403)
        .json({ message: "You are not part of this conversation" });
    }

    await Message.updateMany(
      {
        conversationId,
        sender: { $ne: userId },
        readBy: { $ne: userId },
      },
      { $addToSet: { readBy: userId } }
    );

    conversation.unreadCounts.set(userId.toString(), 0);
    await conversation.save();

    return res.json({ success: true, message: "Messages marked as read" });
  } catch (error) {
    console.error("markAsRead:", error);
    return res.status(500).json({ message: "Server error" });
  }
};

// ==========================================
// 6. GET UNREAD MESSAGE COUNT
// ==========================================
export const getUnreadCount = async (req, res) => {
  try {
    const { userId } = req.params;

    if (!isValidId(userId)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }

    const conversations = await Conversation.find({ participants: userId });
    let total = 0;
    conversations.forEach((c) => {
      total += c.unreadCounts?.get(userId.toString()) || 0;
    });

    return res.json({ unread: total });
  } catch (error) {
    console.error("getUnreadCount:", error);
    return res.status(500).json({ message: "Server error" });
  }
};

// ==========================================
// 7. SEARCH USERS
// ==========================================
export const searchUsers = async (req, res) => {
  try {
    const { q = "", exclude } = req.query;

    const filter = {};

    if (q.trim()) {
      const safe = q.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(safe, "i");
      filter.$or = [
        { fullName: regex },
        { email: regex },
        { headline: regex },
      ];
    }

    // Only apply exclude if valid; don't fail the whole request if malformed
    if (exclude && isValidId(exclude)) {
      filter._id = { $ne: exclude };
    }

    const users = await User.find(filter)
      .select("_id fullName email profilePicture headline role")
      .limit(20)
      .lean();

    console.log(
      `[chat.searchUsers] q="${q}" exclude="${exclude}" -> ${users.length} result(s)`
    );

    return res.json(users);
  } catch (error) {
    console.error("searchUsers:", error);
    return res.status(500).json({ message: "Server error" });
  }
};