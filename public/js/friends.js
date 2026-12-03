import { api, escapeHtml } from './api.js';
import { initAuth, loadSession } from './auth.js';

const userSearchForm = document.getElementById('user-search-form');
const userSearchInput = document.getElementById('user-search-input');
const userSearchResults = document.getElementById('user-search-results');
const incomingEl = document.getElementById('incoming-requests');
const friendsEl = document.getElementById('friends-list');
const outgoingEl = document.getElementById('outgoing-requests');

async function loadFriendsData() {
  try {
    const data = await api('/api/friends');
    renderIncoming(data.incoming || []);
    renderFriends(data.friends || []);
    renderOutgoing(data.outgoing || []);
  } catch {
    incomingEl.innerHTML = '<p class="muted">Sign in to view friend requests.</p>';
    friendsEl.innerHTML = '<p class="muted">Sign in to view your friends.</p>';
    outgoingEl.innerHTML = '';
  }
}

function renderIncoming(items) {
  if (items.length === 0) {
    incomingEl.innerHTML = '<p class="muted">No pending friend requests.</p>';
    return;
  }
  incomingEl.innerHTML = '';
  for (const req of items) {
    const row = document.createElement('div');
    row.className = 'list-row';
    row.innerHTML = `
      <span><strong>${escapeHtml(req.username)}</strong> wants to be your friend</span>
      <div class="control-row">
        <button class="btn primary accept-btn">Accept</button>
        <button class="btn danger decline-btn">Decline</button>
      </div>
    `;
    row.querySelector('.accept-btn').addEventListener('click', async () => {
      await api(`/api/friends/${req.friendship_id}`, {
        method: 'PATCH',
        body: JSON.stringify({ action: 'accept' })
      });
      loadFriendsData();
    });
    row.querySelector('.decline-btn').addEventListener('click', async () => {
      await api(`/api/friends/${req.friendship_id}`, {
        method: 'PATCH',
        body: JSON.stringify({ action: 'decline' })
      });
      loadFriendsData();
    });
    incomingEl.appendChild(row);
  }
}

function renderFriends(items) {
  if (items.length === 0) {
    friendsEl.innerHTML = '<p class="muted">No friends yet. Search for users above!</p>';
    return;
  }
  friendsEl.innerHTML = '';
  for (const friend of items) {
    const row = document.createElement('div');
    row.className = 'list-row';
    row.innerHTML = `
      <span><strong>${escapeHtml(friend.username)}</strong></span>
      <button class="btn danger remove-btn">Unfriend</button>
    `;
    row.querySelector('.remove-btn').addEventListener('click', async () => {
      await api(`/api/friends/${friend.friendship_id}`, { method: 'DELETE' });
      loadFriendsData();
    });
    friendsEl.appendChild(row);
  }
}

function renderOutgoing(items) {
  if (items.length === 0) {
    outgoingEl.innerHTML = '<p class="muted">No sent requests.</p>';
    return;
  }
  outgoingEl.innerHTML = '';
  for (const req of items) {
    const row = document.createElement('div');
    row.className = 'list-row';
    row.innerHTML = `
      <span>Pending request to <strong>${escapeHtml(req.username)}</strong></span>
      <button class="btn cancel-btn">Cancel</button>
    `;
    row.querySelector('.cancel-btn').addEventListener('click', async () => {
      await api(`/api/friends/${req.friendship_id}`, { method: 'DELETE' });
      loadFriendsData();
    });
    outgoingEl.appendChild(row);
  }
}

userSearchForm.addEventListener('submit', async e => {
  e.preventDefault();
  const q = userSearchInput.value.trim();
  if (!q) return;
  try {
    const data = await api(`/api/users/search?q=${encodeURIComponent(q)}`);
    const users = data.users || [];
    if (users.length === 0) {
      userSearchResults.innerHTML = '<p class="muted">No matching users found.</p>';
      return;
    }
    userSearchResults.innerHTML = '';
    for (const u of users) {
      const row = document.createElement('div');
      row.className = 'list-row';
      let actionHtml = '<button class="btn primary add-friend-btn">+ Add Friend</button>';
      if (u.friendship_status === 'accepted') {
        actionHtml = '<span class="abac-badge">✓ Friends</span>';
      } else if (u.friendship_status === 'pending') {
        actionHtml = '<span class="muted">Request Pending</span>';
      }
      row.innerHTML = `<span><strong>${escapeHtml(u.username)}</strong></span>${actionHtml}`;
      const btn = row.querySelector('.add-friend-btn');
      if (btn) {
        btn.addEventListener('click', async () => {
          await api('/api/friends/request', {
            method: 'POST',
            body: JSON.stringify({ targetUserId: u.id })
          });
          btn.replaceWith(Object.assign(document.createElement('span'), {
            className: 'muted',
            textContent: 'Request Sent'
          }));
          loadFriendsData();
        });
      }
      userSearchResults.appendChild(row);
    }
  } catch (err) {
    alert(err.message);
  }
});

initAuth(() => loadFriendsData());
loadSession().then(loadFriendsData);
