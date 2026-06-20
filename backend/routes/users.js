const express = require('express');
const db = require('../db/database');
const { requireAuth, optionalAuth } = require('../middleware/auth');
const { uploadAvatar } = require('../middleware/upload');

const router = express.Router();

function publicUser(user) {
  if (!user) return null;
  const { passwordHash, ...rest } = user;
  return rest;
}

function withCounts(user, viewerId) {
  const followers = db.follows.filter((f) => f.followingId === user.id).length;
  const following = db.follows.filter((f) => f.followerId === user.id).length;
  const postsCount = db.posts.filter((p) => p.userId === user.id).length;
  const isFollowedByViewer = viewerId
    ? !!db.follows.find((f) => f.followerId === viewerId && f.followingId === user.id)
    : false;

  return {
    ...publicUser(user),
    followersCount: followers,
    followingCount: following,
    postsCount,
    isFollowedByViewer
  };
}

// Get a user's profile by username
router.get('/:username', optionalAuth, (req, res) => {
  const user = db.users.find(
    (u) => u.username.toLowerCase() === req.params.username.toLowerCase()
  );
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({ user: withCounts(user, req.userId) });
});

// Update own profile (bio)
router.patch('/me/profile', requireAuth, (req, res) => {
  const { bio } = req.body;
  const updates = {};
  if (typeof bio === 'string') {
    if (bio.length > 280) {
      return res.status(400).json({ error: 'Bio must be 280 characters or fewer' });
    }
    updates.bio = bio;
  }
  const updated = db.users.update(req.userId, updates);
  res.json({ user: withCounts(updated, req.userId) });
});

// Upload/replace avatar
router.post('/me/avatar', requireAuth, uploadAvatar.single('avatar'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No image file uploaded' });
  const avatarUrl = `/uploads/avatars/${req.file.filename}`;
  const updated = db.users.update(req.userId, { avatarUrl });
  res.json({ user: withCounts(updated, req.userId) });
});

// Follow a user
router.post('/:username/follow', requireAuth, (req, res) => {
  const target = db.users.find(
    (u) => u.username.toLowerCase() === req.params.username.toLowerCase()
  );
  if (!target) return res.status(404).json({ error: 'User not found' });
  if (target.id === req.userId) {
    return res.status(400).json({ error: "You can't follow yourself" });
  }

  const existing = db.follows.find(
    (f) => f.followerId === req.userId && f.followingId === target.id
  );
  if (existing) return res.status(409).json({ error: 'Already following this user' });

  db.follows.insert({ followerId: req.userId, followingId: target.id });
  res.status(201).json({ user: withCounts(target, req.userId) });
});

// Unfollow a user
router.delete('/:username/follow', requireAuth, (req, res) => {
  const target = db.users.find(
    (u) => u.username.toLowerCase() === req.params.username.toLowerCase()
  );
  if (!target) return res.status(404).json({ error: 'User not found' });

  const removed = db.follows.removeWhere(
    (f) => f.followerId === req.userId && f.followingId === target.id
  );
  if (!removed) return res.status(404).json({ error: 'You are not following this user' });

  res.json({ user: withCounts(target, req.userId) });
});

// List a user's followers
router.get('/:username/followers', (req, res) => {
  const target = db.users.find(
    (u) => u.username.toLowerCase() === req.params.username.toLowerCase()
  );
  if (!target) return res.status(404).json({ error: 'User not found' });

  const followerIds = db.follows
    .filter((f) => f.followingId === target.id)
    .map((f) => f.followerId);
  const followers = followerIds.map((id) => publicUser(db.users.findById(id)));
  res.json({ followers });
});

// List who a user is following
router.get('/:username/following', (req, res) => {
  const target = db.users.find(
    (u) => u.username.toLowerCase() === req.params.username.toLowerCase()
  );
  if (!target) return res.status(404).json({ error: 'User not found' });

  const followingIds = db.follows
    .filter((f) => f.followerId === target.id)
    .map((f) => f.followingId);
  const following = followingIds.map((id) => publicUser(db.users.findById(id)));
  res.json({ following });
});

module.exports = router;
