const express = require('express');
const db = require('../db/database');
const { requireAuth } = require('../middleware/auth');

const router = express.Router({ mergeParams: true });

function publicUser(user) {
  if (!user) return null;
  const { passwordHash, ...rest } = user;
  return rest;
}

function serializeComment(comment) {
  const author = db.users.findById(comment.userId);
  return {
    id: comment.id,
    content: comment.content,
    createdAt: comment.createdAt,
    postId: comment.postId,
    author: author ? publicUser(author) : null
  };
}

// List comments for a post (oldest first, like a normal thread)
router.get('/posts/:postId/comments', (req, res) => {
  const post = db.posts.findById(req.params.postId);
  if (!post) return res.status(404).json({ error: 'Post not found' });

  const comments = db.comments
    .filter((c) => c.postId === post.id)
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
    .map(serializeComment);

  res.json({ comments });
});

// Add a comment to a post
router.post('/posts/:postId/comments', requireAuth, (req, res) => {
  const post = db.posts.findById(req.params.postId);
  if (!post) return res.status(404).json({ error: 'Post not found' });

  const { content } = req.body;
  if (!content || !content.trim()) {
    return res.status(400).json({ error: 'Comment content is required' });
  }
  if (content.length > 500) {
    return res.status(400).json({ error: 'Comment must be 500 characters or fewer' });
  }

  const comment = db.comments.insert({
    postId: post.id,
    userId: req.userId,
    content: content.trim()
  });

  res.status(201).json({ comment: serializeComment(comment) });
});

// Delete a comment (only by its author)
router.delete('/comments/:id', requireAuth, (req, res) => {
  const comment = db.comments.findById(req.params.id);
  if (!comment) return res.status(404).json({ error: 'Comment not found' });
  if (comment.userId !== req.userId) {
    return res.status(403).json({ error: 'You can only delete your own comments' });
  }

  db.comments.remove(comment.id);
  res.json({ success: true });
});

module.exports = router;
