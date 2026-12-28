import Post from '../modules/post.js';
import cloudinaryModule from 'cloudinary';

const cloudinary = cloudinaryModule.v2;

cloudinary.config({
  cloud_name: process.env.CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_SECRET_KEY
});

export const createPost = async (req, res) => {
  try {
    const { description, userId: bodyUserId } = req.body;
    const userId = bodyUserId || req.headers['_id'];

    if (!userId) {
      return res.status(400).json({ message: 'User ID is required in body or headers' });
    }

    const files = req.files;
    if (!files || files.length === 0) {
      return res.status(400).json({ message: 'Please upload at least one media file' });
    }

    const mediaUploads = files.map((file) =>
      new Promise((resolve, reject) => {
        cloudinary.uploader.upload_stream(
          {
            resource_type: file.mimetype.startsWith('video') ? 'video' : 'image',
            folder: 'social-media/posts',
          },
          (error, result) => {
            if (error) return reject(error);
            resolve({
              url: result.secure_url,
              mediaType: file.mimetype.startsWith('video') ? 'video' : 'image',
              publicId: result.public_id,
            });
          }
        ).end(file.buffer); // Upload from memory buffer
      })
    );

    const media = await Promise.all(mediaUploads);

    const post = new Post({
      user: userId,
      description,
      media
    });

    await post.save();

    res.status(201).json({
      message: 'Post created successfully',
      post
    });
  } catch (error) {
    console.error('Error creating post:', error);
    res.status(500).json({ message: 'Error creating post', error: error.message });
  }
};

// Get all posts
export const getAllPosts = async (req, res) => {
  try {
    const posts = await Post.aggregate([
      { $sample: { size: 100 } },

      // Join post creator's user details
      {
        $lookup: {
          from: 'users',
          localField: 'user',
          foreignField: '_id',
          as: 'user'
        }
      },
      { $unwind: '$user' },

      // Unwind comments for $lookup
      { $unwind: { path: '$comments', preserveNullAndEmptyArrays: true } },

      // Lookup user info for each comment
      {
        $lookup: {
          from: 'users',
          localField: 'comments.user',
          foreignField: '_id',
          as: 'commentUser'
        }
      },
      { $unwind: { path: '$commentUser', preserveNullAndEmptyArrays: true } },

      // Rebuild comments with populated user
      {
        $group: {
          _id: '$_id',
          user: { $first: '$user' },
          description: { $first: '$description' },
          media: { $first: '$media' },
          likes: { $first: '$likes' },
          createdAt: { $first: '$createdAt' },
          updatedAt: { $first: '$updatedAt' },
          comments: {
            $push: {
              $cond: [
                { $ifNull: ['$comments', false] },
                {
                  _id: '$comments._id',
                  text: '$comments.text',
                  createdAt: '$comments.createdAt',
                  user: {
                    _id: '$commentUser._id',
                    fullName: '$commentUser.fullName',
                    profilePicture: '$commentUser.profilePicture',
                    role: '$commentUser.role'
                  }
                },
                '$$REMOVE'
              ]
            }
          }
        }
      },

      // Lookup for likes (array of ObjectIds)
      {
        $lookup: {
          from: 'users',
          localField: 'likes',
          foreignField: '_id',
          as: 'likeUsers'
        }
      },

      // Project result (exclude sensitive data)
      {
        $project: {
          'user.password': 0,
          'user.email': 0,
          'user.__v': 0,
          'likeUsers.password': 0,
          'likeUsers.email': 0,
          'likeUsers.__v': 0
        }
      }
    ]);

    res.status(200).json(posts);
  } catch (error) {
    console.error('Error fetching posts:', error);
    res.status(500).json({ message: 'Error fetching posts', error: error.message });
  }
};

// Get posts by a specific user
export const getPostsByUser = async (req, res) => {
  try {
    const { userId } = req.params; // Get userId from route parameters

    if (!userId) {
      return res.status(400).json({ message: 'User ID is required in route parameters' });
    }

    const posts = await Post.find({ user: userId })
      .populate('user', '-password -email -__v')
      .sort({ createdAt: -1 });

    res.status(200).json(posts);
  } catch (error) {
    console.error('Error fetching user posts:', error);
    res.status(500).json({ 
      message: 'Error fetching user posts', 
      error: error.message 
    });
  }
};

// Update a post
export const updatePost = async (req, res) => {
  try {
    const { postId } = req.params;
    const { description } = req.body;
    const userId = req.body.userId || req.headers['_id'];

if (!userId) {
  return res.status(400).json({ message: 'User ID is required in body or headers' });
}

    const post = await Post.findOne({ _id: postId, user: userId });

    if (!post) {
      return res.status(404).json({ message: 'Post not found or unauthorized' });
    }

    post.description = description || post.description;
    await post.save();

    res.status(200).json({
      message: 'Post updated successfully',
      post
    });
  } catch (error) {
    console.error('Error updating post:', error);
    res.status(500).json({ message: 'Error updating post', error: error.message });
  }
};

// Delete a post
export const deletePost = async (req, res) => {
  try {
    const { postId } = req.params;
    const userId = req.body.userId || req.headers['_id'];

if (!userId) {
  return res.status(400).json({ message: 'User ID is required in body or headers' });
}

    const post = await Post.findOneAndDelete({ _id: postId, user: userId });

    if (!post) {
      return res.status(404).json({ message: 'Post not found or unauthorized' });
    }

    for (const media of post.media) {
      await cloudinary.uploader.destroy(media.publicId, {
        resource_type: media.mediaType === 'video' ? 'video' : 'image'
      });
    }

    res.status(200).json({ message: 'Post deleted successfully' });
  } catch (error) {
    console.error('Error deleting post:', error);
    res.status(500).json({ message: 'Error deleting post', error: error.message });
  }
};

// Like or unlike a post
export const likePost = async (req, res) => {
  try {
    const { postId } = req.params;
    const userId = req.body.userId || req.headers['_id'];

if (!userId) {
  return res.status(400).json({ message: 'User ID is required in body or headers' });
}

    const post = await Post.findById(postId);
    if (!post) return res.status(404).json({ message: 'Post not found' });

    const alreadyLiked = post.likes.includes(userId);
    post.likes = alreadyLiked
      ? post.likes.filter((id) => id.toString() !== userId.toString())
      : [...post.likes, userId];

    await post.save();

    res.status(200).json({
      message: alreadyLiked ? 'Post unliked successfully' : 'Post liked successfully',
      likesCount: post.likes.length,
      isLiked: !alreadyLiked
    });
  } catch (error) {
    console.error('Error liking post:', error);
    res.status(500).json({ message: 'Error liking post', error: error.message });
  }
};

// Add a comment
export const addComment = async (req, res) => {
  try {
    const { postId } = req.params;
    const { text } = req.body;
    const userId = req.body.userId || req.headers['_id'];

if (!userId) {
  return res.status(400).json({ message: 'User ID is required in body or headers' });
}

    if (!text) return res.status(400).json({ message: 'Comment text is required' });

    const post = await Post.findById(postId);
    if (!post) return res.status(404).json({ message: 'Post not found' });

    const comment = { user: userId, text };
    post.comments.push(comment);
    await post.save();

    const newComment = post.comments[post.comments.length - 1];
    await Post.populate(newComment, { path: 'user', select: '-password -email -__v' });

    res.status(201).json({ message: 'Comment added successfully', comment: newComment });
  } catch (error) {
    console.error('Error adding comment:', error);
    res.status(500).json({ message: 'Error adding comment', error: error.message });
  }
};

// Delete a comment
export const deleteComment = async (req, res) => {
  try {
    const { postId, commentId } = req.params;
    const userId = req.body.userId || req.headers['_id'];

if (!userId) {
  return res.status(400).json({ message: 'User ID is required in body or headers' });
}

    const post = await Post.findById(postId);
    if (!post) return res.status(404).json({ message: 'Post not found' });

    const commentIndex = post.comments.findIndex(
      (comment) =>
        comment._id.toString() === commentId &&
        comment.user.toString() === userId.toString()
    );

    if (commentIndex === -1) {
      return res.status(404).json({ message: 'Comment not found or unauthorized' });
    }

    post.comments.splice(commentIndex, 1);
    await post.save();

    res.status(200).json({ message: 'Comment deleted successfully' });
  } catch (error) {
    console.error('Error deleting comment:', error);
    res.status(500).json({ message: 'Error deleting comment', error: error.message });
  }
};
