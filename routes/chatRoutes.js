import express from "express";
import * as chatController from "../controllers/chatController.js";
import chatUpload from "../middleware/chatUploadMiddleware.js";

const router = express.Router();

// ── File upload for chat ──
router.post(
  "/upload",
  chatUpload.single("file"),
  chatController.uploadChatFile
);

// Search users (keep above other GETs)
router.get("/users/search", chatController.searchUsers);

// Conversations
router.post("/conversations", chatController.getOrCreateConversation);
router.get("/conversations/:userId", chatController.getConversations);

// Messages
router.get("/messages/:conversationId", chatController.getMessages);
router.post("/messages", chatController.sendMessage);

// Read receipts & unread
router.post("/read", chatController.markAsRead);
router.get("/unread/:userId", chatController.getUnreadCount);

export default router;