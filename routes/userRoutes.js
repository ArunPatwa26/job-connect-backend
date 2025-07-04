// userRoutes.js
import express from 'express';
import {
  registerUser,
  registerRecruiter,
  loginUser,
  getUserById,
  getAllUsers,
  fillUserProfile,
  updateProfilePicture,
  uploadResume,
  deleteUserAccount
} from '../controllers/userController.js';

import { uploadImage, uploadResume as resumeUpload } from '../config/upload.js';

const router = express.Router();

// Register user (no files)
router.post('/register', registerUser);

// Register recruiter
router.post('/register-recruiter', registerRecruiter);

// Login user
router.post('/login', loginUser);

// Upload profile picture
router.post('/upload/profile-picture/:id', uploadImage.single('profilePicture'), updateProfilePicture);

// Upload resume
router.post('/upload/resume/:id', resumeUpload.single('resume'), uploadResume);

// Get user by id
router.get('/:id', getUserById);

// Get all users (with optional role filter)
router.get('/', getAllUsers);

// Fill/update user profile
router.put('/fill-profile/:id', fillUserProfile);

router.delete('/delete/:id', deleteUserAccount);

export default router;