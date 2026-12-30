import express from 'express';
import {
  registerUser,
  registerRecruiter,
  loginUser,
  getUserById,
  getAllUsers,
  getPublicProfile,
  fillUserProfile,
  updateProfilePicture,
  uploadResume,
  updatePrivacySettings,
  updatePreferences,
  sendConnectionRequest,
  respondConnectionRequest,
  removeConnection,
  toggleFollow,
  recordProfileView,
  blockUser,
  unblockUser,
  deleteUserAccount,
} from '../controllers/userController.js';

import { uploadImage, uploadResume as uploadResumeMiddleware } from '../config/upload.js';

const router = express.Router();

/* ── Public auth routes ─────────────────────────────────── */

router.post('/register', registerUser);
router.post('/register-recruiter', registerRecruiter);
router.post('/login', loginUser);

/* ── Uploads ────────────────────────────────────────────── */

router.post(
  '/upload/profile-picture/:id',
  uploadImage.single('profilePicture'),
  updateProfilePicture
);

// ✅ Upload resume — now saves to the user's profile via the controller
router.post(
  '/upload/resume/:id',
  uploadResumeMiddleware.single('resume'),
  uploadResume
);

/* ── Specific GET routes BEFORE parameterised /:id ─────── */

router.get('/', getAllUsers);

/* ── Networking: connections, follow, views, block ──────── */

// Send a connection request from userId → targetId
router.post('/:userId/connect/:targetId', sendConnectionRequest);

// Accept / reject a connection request
router.post(
  '/:userId/connection-request/:requestId',
  respondConnectionRequest
);

// Remove an existing connection
router.delete('/:userId/connect/:targetId', removeConnection);

// Toggle follow / unfollow
router.post('/:userId/follow/:targetId', toggleFollow);

// Record a profile view (viewerId viewed targetId)
router.post('/:targetId/view/:viewerId', recordProfileView);

// Block / unblock a user
router.post('/:userId/block/:targetId', blockUser);
router.delete('/:userId/block/:targetId', unblockUser);

/* ── Profile updates ────────────────────────────────────── */

router.put('/fill-profile/:id', fillUserProfile);
router.put('/:id/privacy', updatePrivacySettings);
router.put('/:id/preferences', updatePreferences);

/* ── Privacy-aware public profile ───────────────────────── */

router.get('/:id/public', getPublicProfile);

/* ── Single user fetch (must be LAST) ───────────────────── */

router.get('/:id', getUserById);

/* ── Delete account ─────────────────────────────────────── */

router.delete('/delete/:id', deleteUserAccount);

export default router;