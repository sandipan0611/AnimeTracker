import { api } from './api.js';
import { state } from './state.js';

const authForm = document.getElementById('auth-form');
const authUsername = document.getElementById('auth-username');
const authPassword = document.getElementById('auth-password');
const authRegisterBtn = document.getElementById('auth-register-btn');
const authUserInfo = document.getElementById('auth-user-info');
const authUserBadge = document.getElementById('auth-user-badge');
const authLogoutBtn = document.getElementById('auth-logout-btn');

export function renderAuth() {
  if (state.user) {
    authForm.classList.add('hidden');
    authUserInfo.classList.remove('hidden');
    authUserBadge.textContent = state.user.username;
  } else {
    authForm.classList.remove('hidden');
    authUserInfo.classList.add('hidden');
  }
}

export async function loadSession() {
  try {
    const data = await api('/api/auth/me');
    state.user = data.user || null;
  } catch {
    state.user = null;
  }
  renderAuth();
}

export function initAuth(onAuthChange) {
  authForm.addEventListener('submit', async e => {
    e.preventDefault();
    try {
      const data = await api('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          username: authUsername.value.trim(),
          password: authPassword.value
        })
      });
      state.user = data.user;
      renderAuth();
      onAuthChange();
    } catch (err) {
      alert(err.message);
    }
  });

  authRegisterBtn.addEventListener('click', async () => {
    try {
      const data = await api('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          username: authUsername.value.trim(),
          password: authPassword.value
        })
      });
      state.user = data.user;
      renderAuth();
      onAuthChange();
    } catch (err) {
      alert(err.message);
    }
  });

  authLogoutBtn.addEventListener('click', async () => {
    await api('/api/auth/logout', { method: 'POST' });
    state.user = null;
    renderAuth();
    onAuthChange();
  });
}
