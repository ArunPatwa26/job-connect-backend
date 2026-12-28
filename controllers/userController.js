// userController.js
import User from '../modules/user.js';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

// Register user (partial profile allowed)
export const registerUser = async (req, res) => {
  try {
    const { fullName, email, password } = req.body;

    if (!fullName || !email || !password) {
      return res.status(400).json({ message: 'Full name, email, and password are required' });
    }

    // Check if user exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ message: 'User already exists with this email' });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create user - profile fields optional, so ignore if not sent
    const user = new User({
      fullName,
      email,
      password: hashedPassword,
      profile: req.body.profile || {},
      profilePicture: req.body.profilePicture || ''
    });

    await user.save();

    res.status(201).json({ message: 'User registered successfully', userId: user._id });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// Register recruiter
export const registerRecruiter = async (req, res) => {
  try {
    const { fullName, email, password } = req.body;

    if (!fullName || !email || !password) {
      return res.status(400).json({ message: 'Full name, email, and password are required' });
    }

    // Check if user exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ message: 'User already exists with this email' });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create recruiter with role 'recruiter'
    const recruiter = new User({
      fullName,
      email,
      password: hashedPassword,
      role: 'recruiter'
    });

    await recruiter.save();

    res.status(201).json({ 
      message: 'Recruiter registered successfully', 
      userId: recruiter._id,
      role: recruiter.role 
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// Login user
export const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) return res.status(400).json({ message: 'Email and password are required' });

    const user = await User.findOne({ email });
    if (!user) return res.status(400).json({ message: 'Invalid credentials' });

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(400).json({ message: 'Invalid credentials' });

    // Create JWT token (adjust secret and expiry as needed)
    const token = jwt.sign({ userId: user._id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '1d' });

    res.json({ 
      token, 
      userId: user._id, 
      role: user.role,
      fullName: user.fullName,
      profilePicture: user.profilePicture
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// Get user by ID
export const getUserById = async (req, res) => {
  try {
    const { id } = req.params;

    const user = await User.findById(id).select('-password'); // exclude password
    if (!user) return res.status(404).json({ message: 'User not found' });

    res.json(user);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// Get all users
export const getAllUsers = async (req, res) => {
  try {
    const { role } = req.query;
    let query = {};
    
    if (role) {
      query.role = role;
    }

    const users = await User.find(query).select('-password');
    res.json(users);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};


// Fill or update user profile data
export const fillUserProfile = async (req, res) => {
  try {
    const { id } = req.params;
    const { bio, skills, experience, jobType, location, phoneno } = req.body;

    const user = await User.findById(id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    // Update profile fields while preserving existing resumeLink
    user.profile = {
      ...user.profile, // Preserve existing profile data
      bio: bio || user.profile.bio || '',
      skills: Array.isArray(skills) ? skills : 
             (typeof skills === 'string' ? skills.split(',').map(s => s.trim()) : user.profile.skills || []),
      experience: experience || user.profile.experience || '',
      jobType: jobType || user.profile.jobType || '',
      location: location || user.profile.location || '',
      phoneno: phoneno || user.profile.phoneno || null
    };

    await user.save();

    res.status(200).json({ 
      message: 'Profile updated successfully', 
      profile: user.profile 
    });
  } catch (error) {
    console.error('Profile Update Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// Update user profile picture
export const updateProfilePicture = async (req, res) => {
  try {
    const userId = req.params.id;
    if (!req.file) return res.status(400).json({ message: 'No image uploaded' });

    const user = await User.findByIdAndUpdate(
      userId, 
      { profilePicture: req.file.path }, 
      { new: true }
    );
    
    if (!user) return res.status(404).json({ message: 'User not found' });

    res.json({ 
      message: 'Profile picture uploaded', 
      profilePicture: req.file.path 
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// Upload resume
export const uploadResume = async (req, res) => {
  try {
    const userId = req.params.id;

    if (!req.file || !req.file.path) {
      return res.status(400).json({ message: 'No resume uploaded' });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // ✅ Save the full Cloudinary resume URL
    user.profile.resumeLink = req.file.path;
    await user.save();

    res.status(200).json({
      message: 'Resume uploaded successfully',
      resumeLink: req.file.path,
    });
  } catch (error) {
    console.error('Upload Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};


// Delete user account
export const deleteUserAccount = async (req, res) => {
  try {
    const { id } = req.params;

    // Check if the user exists
    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Optional: You could add authorization checks here to ensure only the user
    // or an admin can delete the account

    await User.findByIdAndDelete(id);

    res.status(200).json({ message: 'Account deleted successfully' });
  } catch (error) {
    console.error('Delete Account Error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};
