const express = require('express');
const db = require('../db/database');
const { requireAuth, optionalAuth } = require('../middleware/auth');
const { uploadPostImage } = require('../middleware/upload');

const router = express.Router();

function publicUser(user) {
  if (!user) return null;
  const { passwordHash, ...rest } = user;
  return rest;
}

function serializePost(post, viewerId) {
  const author = db.users.findById(post.userId);
  const likesCount = db.likes.filter((l) => l.postId === post.id).length;
  const commentsCount = db.comments.filter((c) => c.postId === post.id).length;
  const likedByViewer = viewerId
    ? !!db.likes.find((l) => l.postId === post.id && l.userId === viewerId)
    : false;

  return {
    id: post.id,
    content: post.content,
    imageUrl: post.imageUrl || null,
    createdAt: post.createdAt,
    author: author ? publicUser(author) : null,
    likesCount,
    commentsCount,
    likedByViewer
  };
}

function sortByNewest(a, b) {
  return new Date(b.createdAt) - new Date(a.createdAt);
}

// Feed: posts from people the current user follows + their own posts.
// If not logged in, returns the global recent feed.
router.get('/feed', optionalAuth, (req, res) => {
  let posts;
  if (req.userId) {
    const followingIds = db.follows
      .filter((f) => f.followerId === req.userId)
      .map((f) => f.followingId);
    const visibleAuthorIds = new Set([...followingIds, req.userId]);
    posts = db.posts.filter((p) => visibleAuthorIds.has(p.userId));
  } else {
    posts = db.posts.all();
  }
  posts = posts.sort(sortByNewest).map((p) => serializePost(p, req.userId));
  res.json({ posts });
});

// Global/explore feed: all posts, newest first
router.get('/', optionalAuth, (req, res) => {
  const posts = db.posts.all().sort(sortByNewest).map((p) => serializePost(p, req.userId));
  res.json({ posts });
});

// Posts by a specific user
router.get('/user/:username', optionalAuth, (req, res) => {
  const author = db.users.find(
    (u) => u.username.toLowerCase() === req.params.username.toLowerCase()
  );
  if (!author) return res.status(404).json({ error: 'User not found' });

  const posts = db.posts
    .filter((p) => p.userId === author.id)
    .sort(sortByNewest)
    .map((p) => serializePost(p, req.userId));
  res.json({ posts });
});

// Get single post
router.get('/:id', optionalAuth, (req, res) => {
  const post = db.posts.findById(req.params.id);
  if (!post) return res.status(404).json({ error: 'Post not found' });
  res.json({ post: serializePost(post, req.userId) });
});

// Create a post (optional image)
router.post('/', requireAuth, uploadPostImage.single('image'), (req, res) => {
  const { content } = req.body;
  if ((!content || !content.trim()) && !req.file) {
    return res.status(400).json({ error: 'Post must have content or an image' });
  }
  if (content && content.length > 2000) {
    return res.status(400).json({ error: 'Post content must be 2000 characters or fewer' });
  }

  const imageUrl = req.file ? `/uploads/posts/${req.file.filename}` : null;
  const post = db.posts.insert({
    userId: req.userId,
    content: content ? content.trim() : '',
    imageUrl
  });

  res.status(201).json({ post: serializePost(post, req.userId) });
});

// Delete a post (only by its author)
router.delete('/:id', requireAuth, (req, res) => {
  const post = db.posts.findById(req.params.id);
  if (!post) return res.status(404).json({ error: 'Post not found' });
  if (post.userId !== req.userId) {
    return res.status(403).json({ error: 'You can only delete your own posts' });
  }

  db.posts.remove(post.id);
  db.comments.removeWhere((c) => c.postId === post.id);
  db.likes.removeWhere((l) => l.postId === post.id);

  res.json({ success: true });
});

// Like a post
router.post('/:id/like', requireAuth, (req, res) => {
  const post = db.posts.findById(req.params.id);
  if (!post) return res.status(404).json({ error: 'Post not found' });

  const existing = db.likes.find((l) => l.postId === post.id && l.userId === req.userId);
  if (existing) return res.status(409).json({ error: 'You already liked this post' });

  db.likes.insert({ postId: post.id, userId: req.userId });
  res.status(201).json({ post: serializePost(post, req.userId) });
});

// Unlike a post
router.delete('/:id/like', requireAuth, (req, res) => {
  const post = db.posts.findById(req.params.id);
  if (!post) return res.status(404).json({ error: 'Post not found' });

  const removed = db.likes.removeWhere(
    (l) => l.postId === post.id && l.userId === req.userId
  );
  if (!removed) return res.status(404).json({ error: "You haven't liked this post" });

  res.json({ post: serializePost(post, req.userId) });
});

module.exports = router;
