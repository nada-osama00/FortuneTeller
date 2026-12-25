// Accounts: cash / bank / card / wallet containers that transactions post against.
window.FT = window.FT || {};
FT.views = FT.views || {};

FT.views.accounts = (() => {
  const ACCOUNT_TYPES = ['Cash', 'Bank', 'CreditCard', 'Wallet', 'Other'];
  const typeIcon = { Cash: '💵', Bank: '🏦', CreditCard: '💳', Wallet: '👛', Other: '🗂️' };

  async function render(root) {
    root.innerHTML = `
      <div class="row-between" style="margin-bottom:16px;">
        <div><h2 style="font-size:17px;">Your accounts</h2><p class="muted" style="font-size:13px;margin-top:2px;">Where money lives before it becomes a transaction.</p></div>
        <button class="btn btn-accent" id="add-account">${FT.icon('plus')} New account</button>
      </div>
      <div id="accounts-list">${FT.ui.loadingBlock()}</div>`;

    FT.qs('#add-account', root).addEventListener('click', () => openForm());

    try {
      const accounts = await FT.api.accounts.list();
      renderList(accounts);
    } catch (err) {
      FT.qs('#accounts-list', root).innerHTML = FT.ui.emptyState({ icon: 'wallet', title: 'Couldn\u2019t load accounts', text: FT.ui.errorMessage(err) });
    }

    function renderList(accounts) {
      const host = FT.qs('#accounts-list', root);
      if (!accounts.length) {
        host.innerHTML = FT.ui.emptyState({ icon: 'wallet', title: 'No accounts yet', text: 'Add a cash, bank or card account to start logging transactions.' });
        return;
      }
      host.innerHTML = `<div class="grid grid-cols-3">${accounts.map(cardHtml).join('')}</div>`;
      accounts.forEach((a) => {
        FT.qs(`[data-edit="${a.id}"]`, host).addEventListener('click', () => openForm(a));
        FT.qs(`[data-del="${a.id}"]`, host).addEventListener('click', () => remove(a));
      });
    }

    function cardHtml(a) {
      return `
        <div class="card tile">
          <div class="row-between" style="margin-bottom:10px;">
            <span class="badge badge-neutral">${typeIcon[a.type] || ''} ${FT.enumLabel.AccountType[a.type] || a.type}</span>
            <div class="cell-actions">
              <button class="icon-btn" data-edit="${a.id}" title="Edit">${FT.icons.pencil}</button>
              <button class="icon-btn danger" data-del="${a.id}" title="Delete">${FT.icons.trash}</button>
            </div>
          </div>
          <div class="tile-value" style="font-size:17px;">${FT.escapeHtml(a.name)}</div>
          <div class="tile-foot">Added ${FT.date(a.createdAt)}</div>
        </div>`;
    }

    async function remove(account) {
      if (!FT.ui.confirmAction(`Delete "${account.name}"? Its past transactions will keep referencing a removed account.`)) return;
      try {
        await FT.api.accounts.remove(account.id);
        FT.ui.toast('Account deleted', 'success');
        render(root);
      } catch (err) {
        FT.ui.toast(FT.ui.errorMessage(err), 'error');
      }
    }

    function openForm(existing) {
      const isEdit = !!existing;
      FT.ui.openModal({
        title: isEdit ? 'Edit account' : 'New account',
        bodyHtml: `
          <div class="field">
            <label for="acc-name">Name</label>
            <input class="input" id="acc-name" maxlength="150" required value="${isEdit ? FT.escapeHtml(existing.name) : ''}" placeholder="e.g. Everyday checking" />
          </div>
          <div class="field">
            <label for="acc-type">Type</label>
            <select class="input" id="acc-type">
              ${ACCOUNT_TYPES.map((t) => `<option value="${t}" ${isEdit && existing.type === t ? 'selected' : ''}>${typeIcon[t]} ${FT.enumLabel.AccountType[t]}</option>`).join('')}
            </select>
          </div>`,
        footerHtml: `<button type="button" class="btn btn-ghost" id="acc-cancel">Cancel</button>
                      <button type="button" class="btn btn-accent" id="acc-save">${isEdit ? 'Save changes' : 'Add account'}</button>`,
        onMount: (modalRoot, close) => {
          FT.qs('#acc-cancel', modalRoot).addEventListener('click', close);
          FT.qs('#acc-save', modalRoot).addEventListener('click', async () => {
            const saveBtn = FT.qs('#acc-save', modalRoot);
            const payload = {
              name: FT.qs('#acc-name', modalRoot).value.trim(),
              type: FT.qs('#acc-type', modalRoot).value,
            };
            if (!payload.name) { FT.ui.toast('Name is required', 'error'); return; }
            await FT.ui.withLoading(saveBtn, async () => {
              try {
                if (isEdit) await FT.api.accounts.update(existing.id, payload);
                else await FT.api.accounts.create(payload);
                FT.ui.toast(isEdit ? 'Account updated' : 'Account added', 'success');
                close();
                render(root);
              } catch (err) {
                FT.ui.toast(FT.ui.errorMessage(err), 'error');
              }
            });
          });
        },
      });
    }
  }

  return { render };
})();
