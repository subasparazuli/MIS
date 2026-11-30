const TOKEN_STORAGE_KEY = 'mis_auth_token';

export function getAuthToken() {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export async function apiFetch(path, options = {}) {
  const token = getAuthToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const response = await fetch(path, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data?.error || `Request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return data;
}

export const authApi = {
  login: ({ email, password }) =>
    apiFetch('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  signup: ({ name, email, password, confirmPassword }) =>
    apiFetch('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ name, email, password, confirmPassword }),
    }),
  sso: ({ email }) =>
    apiFetch('/api/auth/sso', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
  resetPassword: ({ email, newPassword, confirmPassword }) =>
    apiFetch('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ email, newPassword, confirmPassword }),
    }),
  changePassword: ({ currentPassword, newPassword, confirmPassword }) =>
    apiFetch('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
    }),
  me: () => apiFetch('/api/auth/me'),
};

export const stateApi = {
  bootstrap: () => apiFetch('/api/bootstrap'),
  saveKey: (key, value) =>
    apiFetch(`/api/state/${key}`, {
      method: 'PUT',
      body: JSON.stringify({ value }),
    }),
  reset: () =>
    apiFetch('/api/state/reset', {
      method: 'POST',
    }),
};
