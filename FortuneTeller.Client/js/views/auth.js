// Login / register screen, shown when there is no active session.
window.FT = window.FT || {};
FT.views = FT.views || {};

FT.views.auth = (() => {
  let mode = 'login';

  function render(root) {
    root.innerHTML = `
      <div class="auth-shell">
        <div class="auth-card">
          <div class="auth-brand">
            <div class="brand-mark">${FT.icon('sparkle')}</div>
            <h1>FortuneTeller</h1>
            <p>Track spending, budgets &amp; shared expenses</p>
          </div>
          <div class="card card-pad">
            <div class="auth-tabs">
              <button type="button" data-mode="login" class="${mode === 'login' ? 'active' : ''}">Log in</button>
              <button type="button" data-mode="register" class="${mode === 'register' ? 'active' : ''}">Create account</button>
            </div>
            <div id="auth-error"></div>
            <form id="auth-form" class="stack" style="gap:14px;">
              ${mode === 'register' ? `
                <div class="field">
                  <label for="f-name">Full name</label>
                  <input class="input" id="f-name" name="fullName" required maxlength="200" placeholder="Jordan Avery" />
                </div>` : ''}
              <div class="field">
                <label for="f-email">Email</label>
                <input class="input" id="f-email" name="email" type="email" required maxlength="256" placeholder="you@example.com" />
              </div>
              <div class="field">
                <label for="f-password">Password</label>
                <input class="input" id="f-password" name="password" type="password" required minlength="${mode === 'register' ? 8 : 1}" placeholder="${mode === 'register' ? 'At least 8 characters' : '••••••••'}" />
              </div>
              <button type="submit" class="btn btn-accent btn-block" id="auth-submit">
                ${mode === 'login' ? 'Log in' : 'Create account'}
              </button>
            </form>
          </div>
          <p class="api-base-note">
            API: <span class="mono">${FT.escapeHtml(FT.session.getApiBase())}</span>
            · <button type="button" id="change-api-base">change</button>
          </p>
        </div>
      </div>`;

    FT.qsa('.auth-tabs button', root).forEach((btn) => {
      btn.addEventListener('click', () => { mode = btn.dataset.mode; render(root); });
    });

    FT.qs('#change-api-base', root).addEventListener('click', () => {
      FT.ui.openModal({
        title: 'API base URL',
        bodyHtml: `
          <div class="field">
            <label for="api-base-input">Backend URL</label>
            <input class="input" id="api-base-input" value="${FT.escapeHtml(FT.session.getApiBase())}" placeholder="http://localhost:5189/api" />
            <p class="field-hint">Points at your running FortuneTeller API, e.g. the <span class="mono">http</span> launch profile at <span class="mono">http://localhost:5189/api</span>.</p>
          </div>`,
        footerHtml: `<button type="button" class="btn btn-ghost" id="api-base-cancel">Cancel</button>
                      <button type="button" class="btn btn-primary" id="api-base-save">Save</button>`,
        onMount: (modalRoot, close) => {
          FT.qs('#api-base-cancel', modalRoot).addEventListener('click', close);
          FT.qs('#api-base-save', modalRoot).addEventListener('click', () => {
            const val = FT.qs('#api-base-input', modalRoot).value.trim();
            if (val) FT.session.setApiBase(val);
            close();
            render(root);
          });
        },
      });
    });

    const form = FT.qs('#auth-form', root);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const errBox = FT.qs('#auth-error', root);
      errBox.innerHTML = '';
      const submitBtn = FT.qs('#auth-submit', root);
      const data = Object.fromEntries(new FormData(form).entries());

      await FT.ui.withLoading(submitBtn, async () => {
        try {
          const result = mode === 'login'
            ? await FT.api.auth.login({ email: data.email, password: data.password })
            : await FT.api.auth.register({ fullName: data.fullName, email: data.email, password: data.password });
          FT.session.store(result);
          FT.ui.toast(`Welcome${result.user?.fullName ? ', ' + result.user.fullName.split(' ')[0] : ''}!`, 'success');
          FT.events.emit('auth-changed');
        } catch (err) {
          errBox.innerHTML = `<div class="auth-error">${FT.escapeHtml(FT.ui.errorMessage(err))}</div>`;
        }
      }, mode === 'login' ? 'Logging in…' : 'Creating account…');
    });
  }

  return { render };
})();
