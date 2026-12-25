// Transactions: paged, filterable list of income/expense entries, plus the add/edit form.
window.FT = window.FT || {};
FT.views = FT.views || {};

FT.views.transactions = (() => {
  let filters = { accountId: '', categoryId: '', type: '', from: '', to: '' };
  let page = 1;
  let pageSize = 20;
  let accounts = [];
  let categories = [];

  async function render(root) {
    root.innerHTML = `
      <div class="row-between" style="margin-bottom:16px;">
        <div><h2 style="font-size:17px;">Transactions</h2><p class="muted" style="font-size:13px;margin-top:2px;">Every income and expense entry, filterable by account, category and date.</p></div>
        <button class="btn btn-accent" id="add-tx">${FT.icon('plus')} New transaction</button>
      </div>
      <div class="toolbar" id="tx-filters"></div>
      <div id="tx-body">${FT.ui.loadingBlock()}</div>`;

    try {
      [accounts, categories] = await Promise.all([FT.api.accounts.list(), FT.api.categories.list()]);
    } catch (err) {
      FT.qs('#tx-body', root).innerHTML = FT.ui.emptyState({ icon: 'list', title: 'Couldn\u2019t load data', text: FT.ui.errorMessage(err) });
      return;
    }

    renderFilters();
    FT.qs('#add-tx', root).addEventListener('click', () => openForm());

    if (!accounts.length || !categories.length) {
      FT.qs('#tx-body', root).innerHTML = FT.ui.emptyState({
        icon: 'list', title: 'Set up accounts & categories first',
        text: 'You need at least one account and one category before logging a transaction.',
      });
      return;
    }

    await load();

    function renderFilters() {
      const host = FT.qs('#tx-filters', root);
      host.innerHTML = `
        <div class="field">
          <label for="f-account">Account</label>
          <select class="input" id="f-account"><option value="">All accounts</option>${FT.ui.optionsHtml(accounts, { selected: filters.accountId })}</select>
        </div>
        <div class="field">
          <label for="f-category">Category</label>
          <select class="input" id="f-category"><option value="">All categories</option>${FT.ui.optionsHtml(categories, { selected: filters.categoryId })}</select>
        </div>
        <div class="field">
          <label for="f-type">Type</label>
          <select class="input" id="f-type">
            <option value="">All</option>
            <option value="Income" ${filters.type === 'Income' ? 'selected' : ''}>Income</option>
            <option value="Expense" ${filters.type === 'Expense' ? 'selected' : ''}>Expense</option>
          </select>
        </div>
        <div class="field">
          <label for="f-from">From</label>
          <input class="input" id="f-from" type="date" value="${filters.from}" />
        </div>
        <div class="field">
          <label for="f-to">To</label>
          <input class="input" id="f-to" type="date" value="${filters.to}" />
        </div>
        <div class="toolbar-spacer"></div>
        <button class="btn btn-ghost btn-sm" id="clear-filters">Clear filters</button>`;

      const onChange = () => {
        filters = {
          accountId: FT.qs('#f-account', host).value,
          categoryId: FT.qs('#f-category', host).value,
          type: FT.qs('#f-type', host).value,
          from: FT.qs('#f-from', host).value,
          to: FT.qs('#f-to', host).value,
        };
        page = 1;
        load();
      };
      ['#f-account', '#f-category', '#f-type', '#f-from', '#f-to'].forEach((sel) => FT.qs(sel, host).addEventListener('change', onChange));
      FT.qs('#clear-filters', host).addEventListener('click', () => { filters = { accountId: '', categoryId: '', type: '', from: '', to: '' }; page = 1; renderFilters(); load(); });
    }

    async function load() {
      const body = FT.qs('#tx-body', root);
      body.innerHTML = FT.ui.loadingBlock();
      try {
        const query = {
          accountId: filters.accountId || undefined,
          categoryId: filters.categoryId || undefined,
          type: filters.type || undefined,
          from: filters.from ? new Date(filters.from).toISOString() : undefined,
          to: filters.to ? new Date(filters.to + 'T23:59:59').toISOString() : undefined,
          page, pageSize,
        };
        const result = await FT.api.transactions.list(query);
        renderTable(result);
      } catch (err) {
        body.innerHTML = FT.ui.emptyState({ icon: 'list', title: 'Couldn\u2019t load transactions', text: FT.ui.errorMessage(err) });
      }
    }

    function renderTable(result) {
      const body = FT.qs('#tx-body', root);
      if (!result.items.length) {
        body.innerHTML = FT.ui.emptyState({ icon: 'list', title: 'No transactions found', text: 'Try widening your filters, or add a new transaction.' });
        return;
      }
      const totalPages = Math.max(1, Math.ceil(result.totalCount / result.pageSize));
      body.innerHTML = `
        <div class="table-wrap"><table class="data-table">
          <thead><tr><th>Date</th><th>Account</th><th>Category</th><th>Description</th><th>Type</th><th style="text-align:right;">Amount</th><th style="width:88px;"></th></tr></thead>
          <tbody>${result.items.map(rowHtml).join('')}</tbody>
        </table></div>
        <div class="pagination">
          <span>${result.totalCount} transaction${result.totalCount === 1 ? '' : 's'} · page ${result.page} of ${totalPages}</span>
          <div class="pagination-controls">
            <select class="input" id="page-size" style="width:auto;padding:5px 8px;">
              ${[10, 20, 50, 100].map((n) => `<option value="${n}" ${n === pageSize ? 'selected' : ''}>${n} / page</option>`).join('')}
            </select>
            <button class="btn btn-ghost btn-sm" id="prev-page" ${page <= 1 ? 'disabled' : ''}>Prev</button>
            <button class="btn btn-ghost btn-sm" id="next-page" ${page >= totalPages ? 'disabled' : ''}>Next</button>
          </div>
        </div>`;

      FT.qs('#prev-page', body).addEventListener('click', () => { page = Math.max(1, page - 1); load(); });
      FT.qs('#next-page', body).addEventListener('click', () => { page += 1; load(); });
      FT.qs('#page-size', body).addEventListener('change', (e) => { pageSize = Number(e.target.value); page = 1; load(); });

      result.items.forEach((t) => {
        FT.qs(`[data-edit="${t.id}"]`, body).addEventListener('click', () => openForm(t));
        FT.qs(`[data-del="${t.id}"]`, body).addEventListener('click', () => remove(t));
      });
    }

    function rowHtml(t) {
      const isIncome = t.type === 'Income';
      return `
        <tr>
          <td class="num">${FT.date(t.date)}</td>
          <td>${FT.escapeHtml(t.accountName)}</td>
          <td><span class="badge badge-neutral">${FT.escapeHtml(t.categoryName)}</span></td>
          <td class="cell-muted">${FT.escapeHtml(t.description || '—')}</td>
          <td><span class="badge ${isIncome ? 'badge-accent' : 'badge-expense'}"><span class="badge-dot"></span>${t.type}</span></td>
          <td class="num" style="text-align:right;"><span class="${isIncome ? 'amount-pos' : 'amount-neg'}">${isIncome ? '+' : '-'}${FT.money(t.amount)}</span></td>
          <td><div class="cell-actions">
            <button class="icon-btn" data-edit="${t.id}" title="Edit">${FT.icons.pencil}</button>
            <button class="icon-btn danger" data-del="${t.id}" title="Delete">${FT.icons.trash}</button>
          </div></td>
        </tr>`;
    }

    async function remove(t) {
      if (!FT.ui.confirmAction(`Delete this ${t.type.toLowerCase()} of ${FT.money(t.amount)}?`)) return;
      try {
        await FT.api.transactions.remove(t.id);
        FT.ui.toast('Transaction deleted', 'success');
        load();
      } catch (err) {
        FT.ui.toast(FT.ui.errorMessage(err), 'error');
      }
    }

    function openForm(existing) {
      const isEdit = !!existing;
      let type = existing?.type || 'Expense';
      FT.ui.openModal({
        title: isEdit ? 'Edit transaction' : 'New transaction',
        bodyHtml: `
          <div class="amount-toggle" id="type-toggle">
            <button type="button" data-type="Income" class="${type === 'Income' ? 'active income' : ''}">↓ Income</button>
            <button type="button" data-type="Expense" class="${type === 'Expense' ? 'active expense' : ''}">↑ Expense</button>
          </div>
          <div class="input-row">
            <div class="field">
              <label for="tx-amount">Amount</label>
              <input class="input" id="tx-amount" type="number" min="0.01" step="0.01" required value="${isEdit ? existing.amount : ''}" placeholder="0.00" />
            </div>
            <div class="field">
              <label for="tx-date">Date</label>
              <input class="input" id="tx-date" type="date" required max="${FT.dateInput(new Date().toISOString())}" value="${isEdit ? FT.dateInput(existing.date) : FT.dateInput(new Date().toISOString())}" />
            </div>
          </div>
          <div class="input-row">
            <div class="field">
              <label for="tx-account">Account</label>
              <select class="input" id="tx-account">${FT.ui.optionsHtml(accounts, { selected: existing?.accountId || accounts[0]?.id })}</select>
            </div>
            <div class="field">
              <label for="tx-category">Category</label>
              <select class="input" id="tx-category">${FT.ui.optionsHtml(categories, { selected: existing?.categoryId || categories[0]?.id })}</select>
            </div>
          </div>
          <div class="field">
            <label for="tx-desc">Description <span class="faint">(optional)</span></label>
            <input class="input" id="tx-desc" maxlength="500" value="${isEdit ? FT.escapeHtml(existing.description || '') : ''}" placeholder="e.g. Weekly groceries" />
          </div>`,
        footerHtml: `<button type="button" class="btn btn-ghost" id="tx-cancel">Cancel</button>
                      <button type="button" class="btn btn-accent" id="tx-save">${isEdit ? 'Save changes' : 'Add transaction'}</button>`,
        onMount: (modalRoot, close) => {
          FT.qsa('#type-toggle button', modalRoot).forEach((btn) => {
            btn.addEventListener('click', () => {
              type = btn.dataset.type;
              FT.qsa('#type-toggle button', modalRoot).forEach((b) => b.classList.remove('active', 'income', 'expense'));
              btn.classList.add('active', type === 'Income' ? 'income' : 'expense');
            });
          });
          FT.qs('#tx-cancel', modalRoot).addEventListener('click', close);
          FT.qs('#tx-save', modalRoot).addEventListener('click', async () => {
            const amount = parseFloat(FT.qs('#tx-amount', modalRoot).value);
            const dateVal = FT.qs('#tx-date', modalRoot).value;
            if (!amount || amount <= 0) { FT.ui.toast('Enter an amount greater than zero', 'error'); return; }
            if (!dateVal) { FT.ui.toast('Pick a date', 'error'); return; }
            const payload = {
              accountId: FT.qs('#tx-account', modalRoot).value,
              categoryId: FT.qs('#tx-category', modalRoot).value,
              date: new Date(dateVal + 'T12:00:00Z').toISOString(),
              amount,
              description: FT.qs('#tx-desc', modalRoot).value.trim() || null,
              type,
            };
            const saveBtn = FT.qs('#tx-save', modalRoot);
            await FT.ui.withLoading(saveBtn, async () => {
              try {
                if (isEdit) await FT.api.transactions.update(existing.id, payload);
                else await FT.api.transactions.create(payload);
                FT.ui.toast(isEdit ? 'Transaction updated' : 'Transaction added', 'success');
                close();
                load();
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
