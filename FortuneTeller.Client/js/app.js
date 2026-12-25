// App shell: router, sidebar/topbar chrome, and bootstrap.
window.FT = window.FT || {};

(() => {
  const ROUTES = [
    { pattern: '/dashboard', title: 'Dashboard', subtitle: 'Your month at a glance', view: () => FT.views.dashboard },
    { pattern: '/accounts', title: 'Accounts', subtitle: 'Where your money lives', view: () => FT.views.accounts },
    { pattern: '/categories', title: 'Categories', subtitle: 'Organize how spending is grouped', view: () => FT.views.categories },
    { pattern: '/transactions', title: 'Transactions', subtitle: 'Every income & expense entry', view: () => FT.views.transactions },
    { pattern: '/budgets', title: 'Budgets', subtitle: 'Monthly limits per category', view: () => FT.views.budgets },
    { pattern: '/groups', title: 'Groups', subtitle: 'Shared trips & households', view: () => FT.views.groups },
    { pattern: '/groups/:id', title: 'Group', subtitle: '', view: () => FT.views.groupDetail },
  ];

  const NAV_LINKS = [
    { path: '/dashboard', label: 'Dashboard', icon: 'dashboard' },
    { path: '/accounts', label: 'Accounts', icon: 'wallet' },
    { path: '/categories', label: 'Categories', icon: 'tag' },
    { path: '/transactions', label: 'Transactions', icon: 'list' },
    { path: '/budgets', label: 'Budgets', icon: 'target' },
    { path: '/groups', label: 'Groups', icon: 'users' },
  ];

  function currentPath() {
    const hash = location.hash || '';
    const path = hash.startsWith('#') ? hash.slice(1) : hash;
    return path || '/dashboard';
  }

  function matchRoute(path) {
    const segs = path.split('/').filter(Boolean);
    for (const route of ROUTES) {
      const rsegs = route.pattern.split('/').filter(Boolean);
      if (rsegs.length !== segs.length) continue;
      const params = {};
      let ok = true;
      for (let i = 0; i < rsegs.length; i++) {
        if (rsegs[i].startsWith(':')) params[rsegs[i].slice(1)] = segs[i];
        else if (rsegs[i] !== segs[i]) { ok = false; break; }
      }
      if (ok) return { route, params };
    }
    return null;
  }

  FT.router = {
    navigate(path) { location.hash = `#${path}`; },
  };

  FT.setPageTitle = (title, subtitle) => {
    const t = document.getElementById('page-title');
    const s = document.getElementById('page-subtitle');
    if (t) t.textContent = title;
    if (s) s.textContent = subtitle || '';
  };

  function renderShell() {
    const user = FT.session.getUser();
    const path = currentPath();
    const topLevel = '/' + (path.split('/').filter(Boolean)[0] || '');

    document.getElementById('app').innerHTML = `
      <div class="app-shell">
        <aside class="sidebar">
          <div class="brand">
            <div class="brand-mark">${FT.icon('sparkle')}</div>
            <div>
              <div class="brand-name">FortuneTeller</div>
              <div class="brand-sub">Expense tracker</div>
            </div>
          </div>
          <nav class="nav">
            ${NAV_LINKS.map((l) => `
              <button class="nav-link ${l.path === topLevel ? 'active' : ''}" data-nav="${l.path}">
                ${FT.icon(l.icon)}<span>${l.label}</span>
              </button>`).join('')}
          </nav>
          <div class="sidebar-footer">
            <div class="user-chip">
              <span class="avatar">${FT.initials(user?.fullName)}</span>
              <div>
                <div class="user-chip-name">${FT.escapeHtml(user?.fullName || '')}</div>
                <div class="user-chip-email">${FT.escapeHtml(user?.email || '')}</div>
              </div>
            </div>
            <button class="logout-btn" id="logout-btn">${FT.icon('logout')} Log out</button>
          </div>
        </aside>
        <div class="main">
          <header class="topbar">
            <div>
              <h1 id="page-title">—</h1>
              <div class="topbar-sub" id="page-subtitle"></div>
            </div>
          </header>
          <div class="content" id="route-content"></div>
        </div>
      </div>`;

    FT.qsa('[data-nav]').forEach((btn) => btn.addEventListener('click', () => FT.router.navigate(btn.dataset.nav)));
    document.getElementById('logout-btn').addEventListener('click', async () => {
      const refreshToken = FT.session.getRefreshToken();
      FT.session.clear();
      await FT.api.auth.logout(refreshToken);
      FT.ui.toast('Logged out', 'success');
      FT.events.emit('auth-changed');
    });
  }

  function renderRoute() {
    const path = currentPath();
    const match = matchRoute(path) || matchRoute('/dashboard');
    FT.setPageTitle(match.route.title, match.route.subtitle);
    FT.qsa('[data-nav]').forEach((btn) => btn.classList.toggle('active', btn.dataset.nav === '/' + path.split('/').filter(Boolean)[0]));
    const content = document.getElementById('route-content');
    const view = match.route.view();
    if (!view) { content.innerHTML = FT.ui.emptyState({ title: 'Not found', text: 'That page doesn\u2019t exist.' }); return; }
    view.render(content, match.params);
  }

  function boot() {
    if (!FT.session.isAuthenticated()) {
      document.getElementById('app').innerHTML = '';
      FT.views.auth.render(document.getElementById('app'));
      return;
    }
    renderShell();
    renderRoute();
  }

  window.addEventListener('hashchange', () => {
    if (!FT.session.isAuthenticated()) return;
    renderRoute();
  });

  FT.events.on('auth-changed', boot);
  FT.events.on('session-expired', () => {
    FT.ui.toast('Your session expired — please log in again.', 'error');
    boot();
  });

  document.addEventListener('DOMContentLoaded', boot);
})();
