// Thin wrapper around fetch() for talking to the Express API.
// Handles auth token attachment and consistent error handling.

const API_BASE = '/api';

const Api = {
  token: localStorage.getItem('circular_token') || null,

  setToken(token) {
    this.token = token;
    if (token) {
      localStorage.setItem('circular_token', token);
    } else {
      localStorage.removeItem('circular_token');
    }
  },

  async request(path, { method = 'GET', body, isFormData = false } = {}) {
    const headers = {};
    if (this.token) headers['Authorization'] = `Bearer ${this.token}`;
    if (!isFormData && body !== undefined) headers['Content-Type'] = 'application/json';

    const res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: isFormData ? body : body !== undefined ? JSON.stringify(body) : undefined
    });

    let data = null;
    try {
      data = await res.json();
    } catch (e) {
      // no body
    }

    if (!res.ok) {
      const message = (data && data.error) || `Request failed (${res.status})`;
      throw new Error(message);
    }
    return data;
  },

  // ---- Auth ----
  register(payload) {
    return this.request('/auth/register', { method: 'POST', body: payload });
  },
  login(payload) {
    return this.request('/auth/login', { method: 'POST', body: payload });
  },
  me() {
    return this.request('/auth/me');
  },

  // ---- Users ----
  getUser(username) {
    return this.request(`/users/${encodeURIComponent(username)}`);
  },
  updateBio(bio) {
    return this.request('/users/me/profile', { method: 'PATCH', body: { bio } });
  },
  uploadAvatar(file) {
    const fd = new FormData();
    fd.append('avatar', file);
    return this.request('/users/me/avatar', { method: 'POST', body: fd, isFormData: true });
  },
  follow(username) {
    return this.request(`/users/${encodeURIComponent(username)}/follow`, { method: 'POST' });
  },
  unfollow(username) {
    return this.request(`/users/${encodeURIComponent(username)}/follow`, { method: 'DELETE' });
  },
  getFollowers(username) {
    return this.request(`/users/${encodeURIComponent(username)}/followers`);
  },
  getFollowing(username) {
    return this.request(`/users/${encodeURIComponent(username)}/following`);
  },

  // ---- Posts ----
  getFeed() {
    return this.request('/posts/feed');
  },
  getExplore() {
    return this.request('/posts');
  },
  getUserPosts(username) {
    return this.request(`/posts/user/${encodeURIComponent(username)}`);
  },
  createPost({ content, imageFile }) {
    const fd = new FormData();
    fd.append('content', content || '');
    if (imageFile) fd.append('image', imageFile);
    return this.request('/posts', { method: 'POST', body: fd, isFormData: true });
  },
  deletePost(id) {
    return this.request(`/posts/${id}`, { method: 'DELETE' });
  },
  likePost(id) {
    return this.request(`/posts/${id}/like`, { method: 'POST' });
  },
  unlikePost(id) {
    return this.request(`/posts/${id}/like`, { method: 'DELETE' });
  },

  // ---- Comments ----
  getComments(postId) {
    return this.request(`/posts/${postId}/comments`);
  },
  addComment(postId, content) {
    return this.request(`/posts/${postId}/comments`, { method: 'POST', body: { content } });
  },
  deleteComment(id) {
    return this.request(`/comments/${id}`, { method: 'DELETE' });
  }
};
