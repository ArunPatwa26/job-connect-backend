import express from 'express';
import  * as postController from '../controllers/postController.js';

import uploadMiddleware from '../middleware/uploadMiddleware.js';

const router = express.Router();

// Create a new post (requires authentication and file upload)
router.post(
  '/',

  uploadMiddleware.array('media', 10), // Max 10 files
  postController.createPost
);

// Get all posts in random order
router.get('/', postController.getAllPosts);

// Get posts by a specific user
router.get('/user/:userId', postController.getPostsByUser);

// Update a post (requires authentication)
router.put('/:postId',  postController.updatePost);

// Delete a post (requires authentication)
router.delete('/:postId',  postController.deletePost);

// Like/unlike a post (requires authentication)
router.post('/:postId/like',  postController.likePost);

// Add comment to a post (requires authentication)
router.post('/:postId/comments',  postController.addComment);

// Delete a comment (requires authentication)
router.delete('/:postId/comments/:commentId',  postController.deleteComment);

export default router;
