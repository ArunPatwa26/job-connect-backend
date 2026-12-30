// userController.js
import User from '../modules/user.js';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);

/* ────────────────────────────────────────────────────────────
   1. AUTH — REGISTER / LOGIN
   ──────────────────────────────────────────────────────────── */

export const registerUser = async (req, res) => {
  try {
    const { fullName, email, password, profile, profilePicture, headline } = req.body;

    if (!fullName || !email || !password) {
      return res
        .status(400)
        .json({ message: 'Full name, email, and password are required' });
    }

    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser) {
      return res
        .status(400)
        .json({ message: 'User already exists with this email' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = new User({
      fullName,
      email: email.toLowerCase(),
      password: hashedPassword,
      role: 'user',
      profile: profile || {},
      profilePicture: profilePicture || '',
      headline: headline || '',
    });

    await user.save();

    res.status(201).json({
      message: 'User registered successfully',
      userId: user._id,
      role: user.role,
    });
  } catch (error) {
    console.error('registerUser:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

export const registerRecruiter = async (req, res) => {
  try {
    const { fullName, email, password, companyName, position } = req.body;

    if (!fullName || !email || !password) {
      return res
        .status(400)
        .json({ message: 'Full name, email, and password are required' });
    }

    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser) {
      return res
        .status(400)
        .json({ message: 'User already exists with this email' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const recruiter = new User({
      fullName,
      email: email.toLowerCase(),
      password: hashedPassword,
      role: 'recruiter',
      companyName: companyName || '',
      position: position || '',
    });

    await recruiter.save();

    res.status(201).json({
      message: 'Recruiter registered successfully',
      userId: recruiter._id,
      role: recruiter.role,
    });
  } catch (error) {
    console.error('registerRecruiter:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

export const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    const user = await User.findOne({ email: email.toLowerCase() }).select(
      '+password'
    );
    if (!user) return res.status(400).json({ message: 'Invalid credentials' });

    if (user.isBanned) {
      return res.status(403).json({
        message: user.banReason
          ? `Account suspended: ${user.banReason}`
          : 'Your account has been suspended',
      });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(400).json({ message: 'Invalid credentials' });

    const token = jwt.sign(
      { userId: user._id, role: user.role, tokenVersion: user.tokenVersion },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    // Update lastActiveAt
    user.lastActiveAt = new Date();
    await user.save();

    res.json({
      token,
      userId: user._id,
      role: user.role,
      fullName: user.fullName,
      profilePicture: user.profilePicture,
      headline: user.headline || '',
    });
  } catch (error) {
    console.error('loginUser:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

/* ────────────────────────────────────────────────────────────
   2. READ — GET USER(S)
   ──────────────────────────────────────────────────────────── */

export const getUserById = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidId(id)) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }

    const user = await User.findById(id)
      .select('-password -tokenVersion')
      .populate('connections', 'fullName profilePicture headline')
      .populate('followers', 'fullName profilePicture headline')
      .populate('following', 'fullName profilePicture headline');

    if (!user) return res.status(404).json({ message: 'User not found' });

    res.json({
      ...user.toObject(),
      profileCompletion: user.calculateProfileCompletion
        ? user.calculateProfileCompletion()
        : 0,
    });
  } catch (error) {
    console.error('getUserById:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

export const getAllUsers = async (req, res) => {
  try {
    const { role, search } = req.query;
    const query = {};

    if (role) query.role = role;
    if (search?.trim()) {
      const regex = new RegExp(search.trim(), 'i');
      query.$or = [
        { fullName: regex },
        { email: regex },
        { headline: regex },
        { 'profile.skills': regex },
      ];
    }

    const users = await User.find(query)
      .select('-password -tokenVersion')
      .sort({ createdAt: -1 });

    res.json(users);
  } catch (error) {
    console.error('getAllUsers:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

/**
 * Privacy-aware public profile fetch.
 * GET /api/users/:id/public?viewerId=xxx
 */
export const getPublicProfile = async (req, res) => {
  try {
    const { id } = req.params;
    const viewerId = req.query.viewerId || null;

    if (!isValidId(id)) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }

    const user = await User.findById(id)
      .select('-password -tokenVersion')
      .populate('connections', 'fullName profilePicture headline')
      .populate('followers', 'fullName profilePicture headline')
      .populate('following', 'fullName profilePicture headline')
      .lean();

    if (!user) return res.status(404).json({ message: 'User not found' });

    const visibility = user.privacy?.profileVisibility || 'public';
    const isSelf = viewerId && viewerId === id;
    const isConnection =
      viewerId &&
      user.connections?.some((c) => c._id?.toString() === viewerId);

    if (visibility === 'private' && !isSelf) {
      return res.status(403).json({ message: 'This profile is private' });
    }
    if (visibility === 'connections' && !isSelf && !isConnection) {
      return res
        .status(403)
        .json({ message: 'Only connections can view this profile' });
    }

    // Enforce field-level privacy
    if (!isSelf) {
      if (!user.privacy?.showEmail) delete user.email;
      if (!user.privacy?.showPhone && user.profile) delete user.profile.phoneno;
      if (!user.privacy?.showResume) {
        if (user.profile) delete user.profile.resumeLink;
        delete user.resumeUrl;
      }
    }

    res.json(user);
  } catch (error) {
    console.error('getPublicProfile:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

/* ────────────────────────────────────────────────────────────
   3. UPDATE — PROFILE / PICTURE / RESUME / PRIVACY / PREFS
   ──────────────────────────────────────────────────────────── */

export const fillUserProfile = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidId(id)) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }

    const {
      bio,
      skills,
      experience,
      jobType,
      location,
      phoneno,
      website,
      country,
      industry,
      headline,
      coverPicture,
    } = req.body;

    const user = await User.findById(id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    user.profile = {
      ...user.profile,
      bio: bio ?? user.profile?.bio ?? '',
      skills: Array.isArray(skills)
        ? skills
        : typeof skills === 'string'
        ? skills
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : user.profile?.skills || [],
      experience: experience ?? user.profile?.experience ?? '',
      jobType: jobType ?? user.profile?.jobType ?? '',
      location: location ?? user.profile?.location ?? '',
      phoneno: phoneno ?? user.profile?.phoneno ?? null,
      website: website ?? user.profile?.website ?? '',
      country: country ?? user.profile?.country ?? '',
      industry: industry ?? user.profile?.industry ?? '',
    };

    if (headline !== undefined) user.headline = headline;
    if (coverPicture !== undefined) user.coverPicture = coverPicture;

    await user.save();

    res.status(200).json({
      message: 'Profile updated successfully',
      profile: user.profile,
      headline: user.headline,
    });
  } catch (error) {
    console.error('fillUserProfile:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

export const updateProfilePicture = async (req, res) => {
  try {
    const userId = req.params.id;
    if (!req.file) return res.status(400).json({ message: 'No image uploaded' });

    const user = await User.findByIdAndUpdate(
      userId,
      { profilePicture: req.file.path },
      { new: true }
    ).select('-password');

    if (!user) return res.status(404).json({ message: 'User not found' });

    res.json({
      message: 'Profile picture uploaded',
      profilePicture: req.file.path,
    });
  } catch (error) {
    console.error('updateProfilePicture:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

export const uploadResume = async (req, res) => {
  try {
    const userId = req.params.id;

    if (!req.file || !req.file.path) {
      return res.status(400).json({ message: 'No resume uploaded' });
    }

    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ message: 'User not found' });

    user.profile = user.profile || {};
    user.profile.resumeLink = req.file.path;
    user.resumeUrl = req.file.path;
    user.resumeUpdatedAt = new Date();
    await user.save();

    res.status(200).json({
      message: 'Resume uploaded successfully',
      resumeLink: req.file.path,
    });
  } catch (error) {
    console.error('uploadResume:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

export const updatePrivacySettings = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      profileVisibility,
      showEmail,
      showPhone,
      showResume,
      allowMessages,
      showActivity,
    } = req.body;

    const user = await User.findById(id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    user.privacy = {
      ...user.privacy,
      ...(profileVisibility && { profileVisibility }),
      ...(showEmail !== undefined && { showEmail }),
      ...(showPhone !== undefined && { showPhone }),
      ...(showResume !== undefined && { showResume }),
      ...(allowMessages && { allowMessages }),
      ...(showActivity !== undefined && { showActivity }),
    };

    await user.save();

    res.json({ message: 'Privacy updated', privacy: user.privacy });
  } catch (error) {
    console.error('updatePrivacySettings:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

export const updatePreferences = async (req, res) => {
  try {
    const { id } = req.params;
    const { theme, language, notifications } = req.body;

    const user = await User.findById(id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    user.preferences = {
      ...user.preferences,
      ...(theme && { theme }),
      ...(language && { language }),
      ...(notifications && {
        notifications: {
          ...user.preferences?.notifications,
          ...notifications,
        },
      }),
    };

    await user.save();

    res.json({ message: 'Preferences updated', preferences: user.preferences });
  } catch (error) {
    console.error('updatePreferences:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

/* ────────────────────────────────────────────────────────────
   4. CONNECTIONS & FOLLOW
   ──────────────────────────────────────────────────────────── */

export const sendConnectionRequest = async (req, res) => {
  try {
    const { userId, targetId } = req.params;

    if (userId === targetId) {
      return res.status(400).json({ message: 'Cannot connect to yourself' });
    }
    if (!isValidId(userId) || !isValidId(targetId)) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }

    const [me, target] = await Promise.all([
      User.findById(userId),
      User.findById(targetId),
    ]);

    if (!me || !target) return res.status(404).json({ message: 'User not found' });
    if (me.isBanned || target.isBanned) {
      return res.status(403).json({ message: 'Account unavailable' });
    }
    if (
      me.blockedUsers?.includes(targetId) ||
      target.blockedUsers?.includes(userId)
    ) {
      return res.status(403).json({ message: 'Interaction blocked' });
    }
    if (me.connections.includes(targetId)) {
      return res.status(400).json({ message: 'Already connected' });
    }

    const pendingOutgoing = target.connectionRequests?.find(
      (r) => r.from.toString() === userId && r.status === 'pending'
    );
    if (pendingOutgoing) {
      return res.status(400).json({ message: 'Request already sent' });
    }

    // Auto-accept if the other person already sent a request
    const incoming = me.connectionRequests?.find(
      (r) => r.from.toString() === targetId && r.status === 'pending'
    );
    if (incoming) {
      incoming.status = 'accepted';
      me.connections.push(targetId);
      target.connections.push(userId);
      await Promise.all([me.save(), target.save()]);
      return res.json({
        status: 'accepted',
        message: 'You are now connected',
      });
    }

    target.connectionRequests.push({ from: userId });
    await target.save();

    res.json({ status: 'pending', message: 'Connection request sent' });
  } catch (error) {
    console.error('sendConnectionRequest:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

export const respondConnectionRequest = async (req, res) => {
  try {
    const { userId, requestId } = req.params;
    const { action } = req.body; // "accept" | "reject"

    if (!['accept', 'reject'].includes(action)) {
      return res.status(400).json({ message: 'Invalid action' });
    }

    const me = await User.findById(userId);
    if (!me) return res.status(404).json({ message: 'User not found' });

    const reqDoc = me.connectionRequests.id(requestId);
    if (!reqDoc) return res.status(404).json({ message: 'Request not found' });

    if (action === 'accept') {
      reqDoc.status = 'accepted';
      const sender = await User.findById(reqDoc.from);
      if (sender && !me.connections.includes(reqDoc.from)) {
        me.connections.push(reqDoc.from);
        sender.connections.push(userId);
        await sender.save();
      }
    } else {
      reqDoc.status = 'rejected';
    }

    await me.save();

    res.json({
      message:
        action === 'accept' ? 'Connection accepted' : 'Request rejected',
    });
  } catch (error) {
    console.error('respondConnectionRequest:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

export const removeConnection = async (req, res) => {
  try {
    const { userId, targetId } = req.params;

    await Promise.all([
      User.findByIdAndUpdate(userId, { $pull: { connections: targetId } }),
      User.findByIdAndUpdate(targetId, { $pull: { connections: userId } }),
    ]);

    res.json({ message: 'Connection removed' });
  } catch (error) {
    console.error('removeConnection:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

export const toggleFollow = async (req, res) => {
  try {
    const { userId, targetId } = req.params;

    if (userId === targetId) {
      return res.status(400).json({ message: 'Cannot follow yourself' });
    }

    const [me, target] = await Promise.all([
      User.findById(userId),
      User.findById(targetId),
    ]);

    if (!me || !target) return res.status(404).json({ message: 'User not found' });

    const isFollowing = me.following.includes(targetId);

    if (isFollowing) {
      me.following.pull(targetId);
      target.followers.pull(userId);
    } else {
      me.following.push(targetId);
      target.followers.push(userId);
    }

    await Promise.all([me.save(), target.save()]);

    res.json({
      following: !isFollowing,
      followerCount: target.followers.length,
      message: isFollowing ? 'Unfollowed' : 'Following',
    });
  } catch (error) {
    console.error('toggleFollow:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

/* ────────────────────────────────────────────────────────────
   5. PROFILE VIEWS
   ──────────────────────────────────────────────────────────── */

export const recordProfileView = async (req, res) => {
  try {
    const { targetId, viewerId } = req.params;

    if (!viewerId || !targetId) {
      return res
        .status(400)
        .json({ message: 'viewerId and targetId required' });
    }
    if (viewerId === targetId) return res.json({ recorded: false });

    const target = await User.findById(targetId);
    if (!target) return res.status(404).json({ message: 'User not found' });

    const recent = target.profileViewers?.some(
      (v) =>
        v.user?.toString() === viewerId &&
        Date.now() - new Date(v.viewedAt).getTime() < 24 * 60 * 60 * 1000
    );

    if (!recent) {
      target.profileViewers = target.profileViewers || [];
      target.profileViewers.push({ user: viewerId, viewedAt: new Date() });
      target.profileViews = (target.profileViews || 0) + 1;

      if (target.profileViewers.length > 50) {
        target.profileViewers = target.profileViewers.slice(-50);
      }
      await target.save();
    }

    res.json({ recorded: true, totalViews: target.profileViews });
  } catch (error) {
    console.error('recordProfileView:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

/* ────────────────────────────────────────────────────────────
   6. BLOCK / UNBLOCK
   ──────────────────────────────────────────────────────────── */

export const blockUser = async (req, res) => {
  try {
    const { userId, targetId } = req.params;

    await User.findByIdAndUpdate(userId, {
      $addToSet: { blockedUsers: targetId },
    });

    // Also remove any connections/follows both ways
    await Promise.all([
      User.findByIdAndUpdate(userId, {
        $pull: {
          connections: targetId,
          followers: targetId,
          following: targetId,
        },
      }),
      User.findByIdAndUpdate(targetId, {
        $pull: {
          connections: userId,
          followers: userId,
          following: userId,
        },
      }),
    ]);

    res.json({ message: 'User blocked' });
  } catch (error) {
    console.error('blockUser:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

export const unblockUser = async (req, res) => {
  try {
    const { userId, targetId } = req.params;

    await User.findByIdAndUpdate(userId, {
      $pull: { blockedUsers: targetId },
    });

    res.json({ message: 'User unblocked' });
  } catch (error) {
    console.error('unblockUser:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

/* ────────────────────────────────────────────────────────────
   7. DELETE ACCOUNT
   ──────────────────────────────────────────────────────────── */

export const deleteUserAccount = async (req, res) => {
  try {
    const { id } = req.params;

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    await User.findByIdAndDelete(id);

    res.status(200).json({ message: 'Account deleted successfully' });
  } catch (error) {
    console.error('deleteUserAccount:', error);
    res.status(500).json({ message: 'Server error' });
  }
};