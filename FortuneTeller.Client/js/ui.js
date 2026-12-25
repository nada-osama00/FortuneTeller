// Small UI primitives: toasts, modal, loading/empty helpers, error formatting.
window.FT = window.FT || {};

FT.ui = (() => {
  function toast(message, type = 'info') {
    const stack = document.getElementById('toast-stack');
    if (!stack) return;
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    stack.appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .2s'; setTimeout(() => el.remove(), 200); }, 3600);
  }

  function openModal({ title, bodyHtml, footerHtml = '', onMount, wide = false }) {
    const root = document.getElementById('modal-root');
    root.innerHTML = `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal-box" style="${wide ? 'max-width:640px' : ''}">
          <div class="modal-head">
            <h3>${FT.escapeHtml(title)}</h3>
            <button type="button" class="icon-btn" id="modal-close-btn">${FT.icons.x}</button>
          </div>
          <div class="modal-body">${bodyHtml}</div>
          ${footerHtml ? `<div class="modal-foot">${footerHtml}</div>` : ''}
        </div>
      </div>`;

    const close = () => { root.innerHTML = ''; };
    FT.qs('#modal-close-btn', root).addEventListener('click', close);
    FT.qs('#modal-backdrop', root).addEventListener('click', (e) => { if (e.target.id === 'modal-backdrop') close(); });
    document.addEventListener('keydown', function escHandler(e) {
      if (e.key === 'Escape') { close(); document.removeEventListener('keydown', escHandler); }
    });
    if (onMount) onMount(root, close);
    return { root, close };
  }

  function closeModal() { document.getElementById('modal-root').innerHTML = ''; }

  function confirmAction(message) {
    return window.confirm(message);
  }

  function errorMessage(err) {
    if (err instanceof FT.ApiError) {
      const fields = err.fieldErrors();
      return fields.length ? fields.join(' · ') : err.message;
    }
    return err?.message || 'Something went wrong.';
  }

  function setBtnLoading(btn, loading, loadingLabel) {
    if (!btn) return;
    if (loading) {
      btn.dataset.label = btn.dataset.label || btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = `<span class="spinner"></span> ${loadingLabel || 'Saving…'}`;
    } else {
      btn.disabled = false;
      btn.innerHTML = btn.dataset.label || btn.innerHTML;
    }
  }

  const loadingBlock = () => `<div class="loading-block"><span class="spinner dark"></span></div>`;

  const emptyState = ({ icon = 'inbox', title, text }) => `
    <div class="empty-state">
      ${FT.icon(icon)}
      <h4>${FT.escapeHtml(title)}</h4>
      <p>${FT.escapeHtml(text || '')}</p>
    </div>`;

  function optionsHtml(items, { value = 'id', label = 'name', selected } = {}) {
    return items.map((it) => {
      const v = typeof value === 'function' ? value(it) : it[value];
      const l = typeof label === 'function' ? label(it) : it[label];
      const sel = selected !== undefined && String(selected) === String(v) ? 'selected' : '';
      return `<option value="${FT.escapeHtml(v)}" ${sel}>${FT.escapeHtml(l)}</option>`;
    }).join('');
  }

  async function withLoading(btn, fn, loadingLabel) {
    setBtnLoading(btn, true, loadingLabel);
    try { return await fn(); }
    finally { setBtnLoading(btn, false); }
  }

  return { toast, openModal, closeModal, confirmAction, errorMessage, setBtnLoading, loadingBlock, emptyState, optionsHtml, withLoading };
})();
