import express from 'express';
import {
  registerUser,
  registerRecruiter,
  loginUser,
  getUserById,
  getAllUsers,
  fillUserProfile,
  updateProfilePicture,
  deleteUserAccount
} from '../controllers/userController.js';

import { uploadImage, uploadResume } from '../config/upload.js';

const router = express.Router();

// Register user
router.post('/register', registerUser);
router.post('/register-recruiter', registerRecruiter);
router.post('/login', loginUser);

// Upload profile picture
router.post('/upload/profile-picture/:id', uploadImage.single('profilePicture'), updateProfilePicture);

// ✅ Upload resume (working version)
router.post('/upload/resume/:id', uploadResume.single('resume'), async (req, res) => {
  try {
    const resumeUrl = req.file.path;
    res.status(200).json({ message: 'Resume uploaded successfully', resumeUrl });
  } catch (error) {
    res.status(500).json({ error: 'Resume upload failed', details: error.message });
  }
});

// Get user by ID
router.get('/:id', getUserById);

// Get all users
router.get('/', getAllUsers);

// Update profile
router.put('/fill-profile/:id', fillUserProfile);

// Delete account
router.delete('/delete/:id', deleteUserAccount);

export default router;
