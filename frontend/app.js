// ============================================================
// Circular — frontend app logic
// Vanilla JS, no framework. Manages view switching, rendering,
// and wiring up all the interactive bits.
// ============================================================

const state = {
  currentUser: null,   // logged-in user object
  view: 'auth',         // 'auth' | 'feed' | 'profile'
  feedMode: 'following', // 'following' | 'explore'
  viewedUsername: null,  // for profile view
  composerImageFile: null,
  activeModalPostId: null
};

const el = (id) => document.getElementById(id);

// ---------- Utility ----------

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str ?? '';
  return div.innerHTML;
}

function initials(username) {
  return (username || '?').slice(0, 2).toUpperCase();
}

function avatarStyle(user) {
  if (user && user.avatarUrl) {
    return `style="background-image:url('${escapeHtml(user.avatarUrl)}')"`;
  }
  return '';
}

function timeAgo(isoString) {
  const diff = (Date.now() - new Date(isoString).getTime()) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
  if (diff < 604800) return `${Math.floor(diff / 86400)}d`;
  const d = new Date(isoString);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

let toastTimer = null;
function showToast(message, isError = false) {
  const toast = el('toast');
  toast.textContent = message;
  toast.classList.toggle('toast--error', isError);
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 3200);
}

function handleError(err) {
  console.error(err);
  showToast(err.message || 'Something went wrong', true);
}

// ---------- View switching ----------

function showView(name) {
  state.view = name;
  el('view-auth').hidden = name !== 'auth';
  el('view-feed').hidden = name !== 'feed';
  el('view-profile').hidden = name !== 'profile';

  // Safety net: never leave the comment modal open across a view switch
  // (e.g. logging out or a failed silent re-login shouldn't leave it stuck open).
  closeCommentModal();

  el('topnav').hidden = !state.currentUser;

  document.querySelectorAll('.nav-btn[data-view]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.view === name);
  });
}

// ---------- Auth ----------

el('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const errorEl = el('loginError');
  errorEl.textContent = '';
  const formData = new FormData(e.target);
  try {
    const { token, user } = await Api.login({
      username: formData.get('username'),
      password: formData.get('password')
    });
    Api.setToken(token);
    state.currentUser = user;
    await enterApp();
  } catch (err) {
    errorEl.textContent = err.message;
  }
});

el('registerForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const errorEl = el('registerError');
  errorEl.textContent = '';
  const formData = new FormData(e.target);
  try {
    const { token, user } = await Api.register({
      username: formData.get('username'),
      email: formData.get('email'),
      password: formData.get('password')
    });
    Api.setToken(token);
    state.currentUser = user;
    await enterApp();
  } catch (err) {
    errorEl.textContent = err.message;
  }
});

el('logoutBtn').addEventListener('click', () => {
  Api.setToken(null);
  state.currentUser = null;
  showView('auth');
});

async function enterApp() {
  renderSidebarUser();
  applyAvatarBg(el('composerAvatar'), state.currentUser);
  showView('feed');
  await loadFeed();
}

function applyAvatarBg(node, user) {
  if (user && user.avatarUrl) {
    node.style.backgroundImage = `url('${user.avatarUrl}')`;
    node.textContent = '';
  } else {
    node.style.backgroundImage = '';
    node.textContent = initials(user ? user.username : '?');
  }
}

function renderSidebarUser() {
  const wrap = el('sideUser');
  const u = state.currentUser;
  wrap.innerHTML = `
    <div class="avatar avatar--md" id="sideUserAvatar"></div>
    <div>
      <div class="side-user-name">${escapeHtml(u.username)}</div>
      <div class="side-user-handle">@${escapeHtml(u.username)}</div>
    </div>
  `;
  applyAvatarBg(el('sideUserAvatar'), u);
  wrap.style.cursor = 'pointer';
  wrap.onclick = () => openProfile(u.username);
}

// ---------- Top nav ----------

document.querySelectorAll('.nav-btn[data-view]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const view = btn.dataset.view;
    if (view === 'feed') { state.feedMode = 'following'; showView('feed'); loadFeed(); }
    if (view === 'explore') { state.feedMode = 'explore'; showView('feed'); loadFeed(); }
    if (view === 'profile') openProfile(state.currentUser.username);
  });
});

el('brandHome').addEventListener('click', () => {
  if (state.currentUser) { showView('feed'); loadFeed(); }
});

// ---------- Feed ----------

document.querySelectorAll('.feed-toggle-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.feedMode = btn.dataset.feed;
    document.querySelectorAll('.feed-toggle-btn').forEach((b) =>
      b.classList.toggle('is-active', b === btn)
    );
    loadFeed();
  });
});

async function loadFeed() {
  const list = el('feedList');
  const emptyNote = el('feedEmpty');
  list.innerHTML = '';
  emptyNote.hidden = true;

  document.querySelectorAll('.feed-toggle-btn').forEach((b) =>
    b.classList.toggle('is-active', b.dataset.feed === state.feedMode)
  );

  try {
    const { posts } =
      state.feedMode === 'following' ? await Api.getFeed() : await Api.getExplore();

    if (posts.length === 0) {
      emptyNote.hidden = false;
      emptyNote.textContent =
        state.feedMode === 'following'
          ? "No posts yet. Follow people or post something to get your feed going."
          : 'No posts yet anywhere — be the first.';
      return;
    }
    posts.forEach((post) => list.appendChild(renderPostCard(post)));
  } catch (err) {
    handleError(err);
  }
}

// ---------- Composer ----------

el('composerImage').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  state.composerImageFile = file;
  const reader = new FileReader();
  reader.onload = () => {
    el('composerPreviewImg').src = reader.result;
    el('composerPreview').hidden = false;
  };
  reader.readAsDataURL(file);
});

el('composerPreviewRemove').addEventListener('click', () => {
  state.composerImageFile = null;
  el('composerImage').value = '';
  el('composerPreview').hidden = true;
});

el('composer').addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = el('composerText').value.trim();
  if (!text && !state.composerImageFile) {
    showToast('Write something or add an image first', true);
    return;
  }
  const submitBtn = e.target.querySelector('button[type="submit"]');
  submitBtn.disabled = true;
  try {
    await Api.createPost({ content: text, imageFile: state.composerImageFile });
    el('composerText').value = '';
    state.composerImageFile = null;
    el('composerImage').value = '';
    el('composerPreview').hidden = true;
    showToast('Posted');
    state.feedMode = 'following';
    await loadFeed();
  } catch (err) {
    handleError(err);
  } finally {
    submitBtn.disabled = false;
  }
});

// ---------- Post card rendering ----------

function renderPostCard(post) {
  const card = document.createElement('article');
  card.className = 'post-card';
  card.dataset.postId = post.id;

  const isOwn = state.currentUser && post.author && post.author.id === state.currentUser.id;

  card.innerHTML = `
    <div class="post-head">
      <div class="avatar avatar--md post-avatar"></div>
      <div class="post-head-text">
        <div class="post-author-row">
          <button class="post-author">${escapeHtml(post.author ? post.author.username : 'unknown')}</button>
          <span class="post-time">${timeAgo(post.createdAt)}</span>
          ${isOwn ? '<button class="post-delete" title="Delete post">Delete</button>' : ''}
        </div>
        ${post.content ? `<p class="post-body">${escapeHtml(post.content)}</p>` : ''}
      </div>
    </div>
    ${post.imageUrl ? `<div class="post-image"><img src="${escapeHtml(post.imageUrl)}" alt=""></div>` : ''}
    <div class="post-actions">
      <button class="action-btn like-btn ${post.likedByViewer ? 'is-liked' : ''}">
        <span class="icon">${post.likedByViewer ? '♥' : '♡'}</span>
        <span class="like-count">${post.likesCount}</span>
      </button>
      <button class="action-btn comment-btn">
        <span class="icon">💬</span>
        <span>${post.commentsCount}</span>
      </button>
    </div>
  `;

  applyAvatarBg(card.querySelector('.post-avatar'), post.author);

  card.querySelector('.post-author').addEventListener('click', () => {
    if (post.author) openProfile(post.author.username);
  });

  card.querySelector('.like-btn').addEventListener('click', async () => {
    if (!state.currentUser) return;
    await toggleLike(post, card);
  });

  card.querySelector('.comment-btn').addEventListener('click', () => {
    openCommentModal(post);
  });

  const deleteBtn = card.querySelector('.post-delete');
  if (deleteBtn) {
    deleteBtn.addEventListener('click', async () => {
      if (!confirm('Delete this post?')) return;
      try {
        await Api.deletePost(post.id);
        card.remove();
        showToast('Post deleted');
      } catch (err) {
        handleError(err);
      }
    });
  }

  return card;
}

async function toggleLike(post, card) {
  const btn = card.querySelector('.like-btn');
  const icon = btn.querySelector('.icon');
  const countEl = btn.querySelector('.like-count');
  const wasLiked = btn.classList.contains('is-liked');

  // optimistic update
  btn.classList.toggle('is-liked', !wasLiked);
  icon.textContent = wasLiked ? '♡' : '♥';
  countEl.textContent = Number(countEl.textContent) + (wasLiked ? -1 : 1);

  try {
    const { post: updated } = wasLiked ? await Api.unlikePost(post.id) : await Api.likePost(post.id);
    countEl.textContent = updated.likesCount;
  } catch (err) {
    // revert on failure
    btn.classList.toggle('is-liked', wasLiked);
    icon.textContent = wasLiked ? '♥' : '♡';
    countEl.textContent = Number(countEl.textContent) + (wasLiked ? 1 : -1);
    handleError(err);
  }
}

// ---------- Profile ----------

async function openProfile(username) {
  state.viewedUsername = username;
  showView('profile');
  el('navProfile').classList.toggle(
    'is-active',
    state.currentUser && username === state.currentUser.username
  );

  try {
    const [{ user }, { posts }, { followers }, { following }] = await Promise.all([
      Api.getUser(username),
      Api.getUserPosts(username),
      Api.getFollowers(username),
      Api.getFollowing(username)
    ]);
    renderProfile(user, posts, followers, following);
  } catch (err) {
    handleError(err);
  }
}

function renderProfile(user, posts, followers, following) {
  const isOwn = state.currentUser && user.id === state.currentUser.id;

  el('profileUsername').textContent = `@${user.username}`;
  el('profileBio').textContent = user.bio || (isOwn ? 'No bio yet — tell people about yourself.' : '');
  el('statPosts').textContent = user.postsCount;
  el('statFollowers').textContent = user.followersCount;
  el('statFollowing').textContent = user.followingCount;

  const avatarSpan = el('profileAvatar');
  applyAvatarBg(avatarSpan, user);

  el('avatarEditHint').hidden = !isOwn;
  el('profileAvatarWrap').style.cursor = isOwn ? 'pointer' : 'default';

  const followBtn = el('followBtn');
  const editBioBtn = el('editBioBtn');

  if (isOwn) {
    followBtn.hidden = true;
    editBioBtn.hidden = false;
  } else if (state.currentUser) {
    followBtn.hidden = false;
    editBioBtn.hidden = true;
    setFollowButtonState(followBtn, user.isFollowedByViewer);
    followBtn.onclick = async () => {
      try {
        followBtn.disabled = true;
        if (followBtn.classList.contains('is-following')) {
          await Api.unfollow(user.username);
          user.isFollowedByViewer = false;
          user.followersCount -= 1;
        } else {
          await Api.follow(user.username);
          user.isFollowedByViewer = true;
          user.followersCount += 1;
        }
        setFollowButtonState(followBtn, user.isFollowedByViewer);
        el('statFollowers').textContent = user.followersCount;
      } catch (err) {
        handleError(err);
      } finally {
        followBtn.disabled = false;
      }
    };
  } else {
    followBtn.hidden = true;
    editBioBtn.hidden = true;
  }

  // Bio editing
  el('bioForm').hidden = true;
  editBioBtn.onclick = () => {
    el('bioInput').value = user.bio || '';
    el('bioForm').hidden = false;
  };
  el('bioCancel').onclick = () => { el('bioForm').hidden = true; };

  // Avatar upload
  if (isOwn) {
    el('profileAvatarInput').onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const { user: updated } = await Api.uploadAvatar(file);
        state.currentUser.avatarUrl = updated.avatarUrl;
        applyAvatarBg(avatarSpan, updated);
        renderSidebarUser();
        applyAvatarBg(el('composerAvatar'), state.currentUser);
        showToast('Avatar updated');
      } catch (err) {
        handleError(err);
      }
    };
  }

  // Posts
  const postList = el('profilePosts');
  const emptyNote = el('profileEmpty');
  postList.innerHTML = '';
  if (posts.length === 0) {
    emptyNote.hidden = false;
  } else {
    emptyNote.hidden = true;
    posts.forEach((post) => postList.appendChild(renderPostCard(post)));
  }

  // Followers / following side lists
  renderPeopleList(el('followersList'), followers, 'No followers yet.');
  renderPeopleList(el('followingList'), following, 'Not following anyone yet.');
}

function setFollowButtonState(btn, isFollowing) {
  btn.classList.toggle('is-following', isFollowing);
  btn.textContent = isFollowing ? 'Following' : 'Follow';
}

function renderPeopleList(container, people, emptyText) {
  container.innerHTML = '';
  if (people.length === 0) {
    container.innerHTML = `<p class="side-note">${escapeHtml(emptyText)}</p>`;
    return;
  }
  people.forEach((person) => {
    const row = document.createElement('button');
    row.className = 'people-row';
    row.innerHTML = `
      <div class="avatar avatar--sm"></div>
      <span class="people-name">${escapeHtml(person.username)}</span>
    `;
    applyAvatarBg(row.querySelector('.avatar'), person);
    row.addEventListener('click', () => openProfile(person.username));
    container.appendChild(row);
  });
}

el('bioForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const bio = el('bioInput').value.trim();
  try {
    await Api.updateBio(bio);
    el('bioForm').hidden = true;
    await openProfile(state.viewedUsername);
    showToast('Bio updated');
  } catch (err) {
    handleError(err);
  }
});

// ---------- Comment modal ----------

async function openCommentModal(post) {
  state.activeModalPostId = post.id;
  const modal = el('commentModal');
  modal.hidden = false;

  const wrap = el('modalPostWrap');
  wrap.innerHTML = '';
  wrap.appendChild(renderPostCard(post));

  await refreshComments(post.id);
  el('commentInput').value = '';
  el('commentInput').focus();
}

function closeCommentModal() {
  el('commentModal').hidden = true;
  state.activeModalPostId = null;
}

el('modalClose').addEventListener('click', closeCommentModal);
el('modalBackdrop').addEventListener('click', closeCommentModal);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !el('commentModal').hidden) closeCommentModal();
});

async function refreshComments(postId) {
  const container = el('modalComments');
  container.innerHTML = '<p class="side-note">Loading replies…</p>';
  try {
    const { comments } = await Api.getComments(postId);
    container.innerHTML = '';
    if (comments.length === 0) {
      container.innerHTML = '<p class="side-note">No replies yet — start the conversation.</p>';
      return;
    }
    comments.forEach((c) => container.appendChild(renderCommentRow(c)));
  } catch (err) {
    handleError(err);
  }
}

function renderCommentRow(comment) {
  const row = document.createElement('div');
  row.className = 'comment-row';
  const isOwn = state.currentUser && comment.author && comment.author.id === state.currentUser.id;

  row.innerHTML = `
    <div class="avatar avatar--sm"></div>
    <div class="comment-body">
      <span class="comment-author">${escapeHtml(comment.author ? comment.author.username : 'unknown')}</span>
      <span class="comment-time">${timeAgo(comment.createdAt)}</span>
      <p class="comment-text">${escapeHtml(comment.content)}</p>
    </div>
    ${isOwn ? '<button class="comment-delete" title="Delete reply">✕</button>' : ''}
  `;
  applyAvatarBg(row.querySelector('.avatar'), comment.author);

  const deleteBtn = row.querySelector('.comment-delete');
  if (deleteBtn) {
    deleteBtn.addEventListener('click', async () => {
      try {
        await Api.deleteComment(comment.id);
        row.remove();
        bumpCommentCount(comment.postId, -1);
      } catch (err) {
        handleError(err);
      }
    });
  }

  return row;
}

function bumpCommentCount(postId, delta) {
  document.querySelectorAll(`.post-card[data-post-id="${postId}"] .comment-btn span:last-child`)
    .forEach((span) => {
      span.textContent = Number(span.textContent) + delta;
    });
}

el('commentForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!state.activeModalPostId) {
    closeCommentModal();
    return;
  }
  const input = el('commentInput');
  const content = input.value.trim();
  if (!content) return;
  try {
    await Api.addComment(state.activeModalPostId, content);
    input.value = '';
    await refreshComments(state.activeModalPostId);
    bumpCommentCount(state.activeModalPostId, 1);
  } catch (err) {
    handleError(err);
  }
});

// ---------- Boot ----------

(async function init() {
  if (Api.token) {
    try {
      const { user } = await Api.me();
      state.currentUser = user;
      await enterApp();
      return;
    } catch (err) {
      Api.setToken(null);
    }
  }
  showView('auth');
})();
