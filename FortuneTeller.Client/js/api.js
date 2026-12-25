// API client: base URL + token storage, fetch wrapper with auto refresh, typed endpoints.
window.FT = window.FT || {};

(() => {
  const LS = {
    base: 'ft.apiBase',
    access: 'ft.accessToken',
    accessExp: 'ft.accessTokenExpiresAtUtc',
    refresh: 'ft.refreshToken',
    user: 'ft.user',
  };

  const DEFAULT_BASE = 'http://localhost:5189/api';

  function safeGet(key) { try { return localStorage.getItem(key); } catch { return null; } }
  function safeSet(key, val) { try { if (val === null || val === undefined) localStorage.removeItem(key); else localStorage.setItem(key, val); } catch {} }

  class ApiError extends Error {
    constructor(status, title, detail, errors) {
      super(detail || title || 'Request failed');
      this.status = status;
      this.title = title;
      this.errors = errors || null;
    }
    fieldErrors() {
      if (!this.errors) return [];
      return Object.entries(this.errors).flatMap(([field, msgs]) => msgs.map((m) => `${field}: ${m}`));
    }
  }
  FT.ApiError = ApiError;

  const session = {
    getApiBase() { return safeGet(LS.base) || DEFAULT_BASE; },
    setApiBase(url) { safeSet(LS.base, url.replace(/\/+$/, '')); },
    getAccessToken() { return safeGet(LS.access); },
    getRefreshToken() { return safeGet(LS.refresh); },
    getUser() { const raw = safeGet(LS.user); try { return raw ? JSON.parse(raw) : null; } catch { return null; } },
    isAccessTokenFresh() {
      const exp = safeGet(LS.accessExp);
      if (!exp) return false;
      return new Date(exp).getTime() - Date.now() > 10_000;
    },
    isAuthenticated() { return !!this.getRefreshToken() && !!this.getUser(); },
    store(authResponse) {
      safeSet(LS.access, authResponse.accessToken);
      safeSet(LS.accessExp, authResponse.accessTokenExpiresAtUtc);
      safeSet(LS.refresh, authResponse.refreshToken);
      safeSet(LS.user, JSON.stringify(authResponse.user));
    },
    clear() {
      safeSet(LS.access, null);
      safeSet(LS.accessExp, null);
      safeSet(LS.refresh, null);
      safeSet(LS.user, null);
    },
  };
  FT.session = session;

  let refreshPromise = null;
  async function refreshAccessToken() {
    if (refreshPromise) return refreshPromise;
    const refreshToken = session.getRefreshToken();
    if (!refreshToken) return false;
    refreshPromise = (async () => {
      try {
        const res = await rawRequest('POST', '/auth/refresh', { refreshToken });
        session.store(res);
        return true;
      } catch {
        session.clear();
        return false;
      } finally {
        refreshPromise = null;
      }
    })();
    return refreshPromise;
  }

  function buildUrl(path, query) {
    const url = new URL(session.getApiBase().replace(/\/$/, '') + path);
    if (query) {
      Object.entries(query).forEach(([k, v]) => {
        if (v === undefined || v === null || v === '') return;
        url.searchParams.set(k, v);
      });
    }
    return url.toString();
  }

  async function rawRequest(method, path, body, { query, auth } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (auth) {
      const token = session.getAccessToken();
      if (token) headers.Authorization = `Bearer ${token}`;
    }

    let res;
    try {
      res = await fetch(buildUrl(path, query), {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch (err) {
      throw new ApiError(0, 'Network error', `Couldn't reach the API at ${session.getApiBase()}. Is the backend running?`);
    }

    if (res.status === 204) return null;

    const text = await res.text();
    const data = text ? JSON.parse(text) : null;

    if (!res.ok) {
      const title = data?.title || res.statusText;
      const detail = data?.detail || title;
      throw new ApiError(res.status, title, detail, data?.errors);
    }
    return data;
  }

  async function request(method, path, body, opts = {}) {
    const auth = opts.auth !== false;
    try {
      return await rawRequest(method, path, body, { ...opts, auth });
    } catch (err) {
      if (auth && err instanceof ApiError && err.status === 401 && session.getRefreshToken()) {
        const ok = await refreshAccessToken();
        if (ok) return rawRequest(method, path, body, { ...opts, auth });
        FT.events.emit('session-expired');
      }
      throw err;
    }
  }

  // Minimal pub/sub so app.js can react to auth/session events from anywhere.
  FT.events = (() => {
    const listeners = {};
    return {
      on(evt, fn) { (listeners[evt] ||= []).push(fn); return () => { listeners[evt] = listeners[evt].filter((f) => f !== fn); }; },
      emit(evt, payload) { (listeners[evt] || []).forEach((fn) => fn(payload)); },
    };
  })();

  FT.api = {
    auth: {
      register: (data) => request('POST', '/auth/register', data, { auth: false }),
      login: (data) => request('POST', '/auth/login', data, { auth: false }),
      logout: (refreshToken) => request('POST', '/auth/logout', { refreshToken }, { auth: false }).catch(() => {}),
    },
    accounts: {
      list: () => request('GET', '/accounts'),
      get: (id) => request('GET', `/accounts/${id}`),
      create: (data) => request('POST', '/accounts', data),
      update: (id, data) => request('PUT', `/accounts/${id}`, data),
      remove: (id) => request('DELETE', `/accounts/${id}`),
    },
    categories: {
      list: () => request('GET', '/categories'),
      get: (id) => request('GET', `/categories/${id}`),
      create: (data) => request('POST', '/categories', data),
      update: (id, data) => request('PUT', `/categories/${id}`, data),
      remove: (id) => request('DELETE', `/categories/${id}`),
    },
    transactions: {
      list: (query) => request('GET', '/transactions', undefined, { query }),
      get: (id) => request('GET', `/transactions/${id}`),
      create: (data) => request('POST', '/transactions', data),
      update: (id, data) => request('PUT', `/transactions/${id}`, data),
      remove: (id) => request('DELETE', `/transactions/${id}`),
    },
    budgets: {
      list: (month) => request('GET', '/budgets', undefined, { query: { month } }),
      set: (data) => request('PUT', '/budgets', data),
      remove: (id) => request('DELETE', `/budgets/${id}`),
    },
    groups: {
      list: () => request('GET', '/groups'),
      get: (id) => request('GET', `/groups/${id}`),
      create: (data) => request('POST', '/groups', data),
      addMember: (id, data) => request('POST', `/groups/${id}/members`, data),
      removeMember: (id, userId) => request('DELETE', `/groups/${id}/members/${userId}`),
    },
    groupExpenses: {
      list: (groupId) => request('GET', `/groups/${groupId}/expenses`),
      add: (groupId, data) => request('POST', `/groups/${groupId}/expenses`, data),
    },
    settlements: {
      balances: (groupId) => request('GET', `/groups/${groupId}/balances`),
      simplify: (groupId) => request('GET', `/groups/${groupId}/simplify-debts`),
      settleUp: (groupId, data) => request('POST', `/groups/${groupId}/settlements`, data),
    },
  };
})();
