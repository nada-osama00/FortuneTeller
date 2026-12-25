// Dashboard: this month's income/expense/net, budget highlights, and recent activity.
window.FT = window.FT || {};
FT.views = FT.views || {};

FT.views.dashboard = (() => {
  async function render(root) {
    root.innerHTML = FT.ui.loadingBlock();

    const now = new Date();
    const from = FT.startOfMonth(now);
    const to = FT.endOfMonth(now);

    let accounts = [], categories = [], budgets = [], txPage = { items: [], totalCount: 0 }, recent = { items: [] };
    try {
      [accounts, categories, budgets, txPage, recent] = await Promise.all([
        FT.api.accounts.list(),
        FT.api.categories.list(),
        FT.api.budgets.list(from.toISOString()),
        FT.api.transactions.list({ from: from.toISOString(), to: to.toISOString(), pageSize: 100 }),
        FT.api.transactions.list({ pageSize: 6 }),
      ]);
    } catch (err) {
      root.innerHTML = FT.ui.emptyState({ icon: 'dashboard', title: 'Couldn\u2019t load the dashboard', text: FT.ui.errorMessage(err) });
      return;
    }

    if (!accounts.length || !categories.length) {
      root.innerHTML = `
        ${FT.ui.emptyState({
          icon: 'sparkle',
          title: 'Welcome to FortuneTeller',
          text: 'Set up at least one account and one category to start tracking your money.',
        })}
        <div class="row-between" style="justify-content:center;gap:10px;">
          <button class="btn btn-accent" id="go-accounts">${FT.icon('wallet')} Add an account</button>
          <button class="btn btn-ghost" id="go-categories">${FT.icon('tag')} Add a category</button>
        </div>`;
      FT.qs('#go-accounts', root).addEventListener('click', () => FT.router.navigate('/accounts'));
      FT.qs('#go-categories', root).addEventListener('click', () => FT.router.navigate('/categories'));
      return;
    }

    const income = txPage.items.filter((t) => t.type === 'Income').reduce((s, t) => s + t.amount, 0);
    const expense = txPage.items.filter((t) => t.type === 'Expense').reduce((s, t) => s + t.amount, 0);
    const net = income - expense;
    const capped = txPage.totalCount > txPage.items.length;

    const topBudgets = [...budgets].sort((a, b) => b.progressPercentage - a.progressPercentage).slice(0, 4);

    root.innerHTML = `
      <div class="grid grid-cols-3" style="margin-bottom:20px;">
        <div class="card tile">
          <div class="tile-label">Income this month</div>
          <div class="tile-value num positive">${FT.money(income)}</div>
          <div class="tile-foot">${FT.monthLabel(now)}</div>
        </div>
        <div class="card tile">
          <div class="tile-label">Expenses this month</div>
          <div class="tile-value num negative">${FT.money(expense)}</div>
          <div class="tile-foot">${FT.monthLabel(now)}</div>
        </div>
        <div class="card tile">
          <div class="tile-label">Net</div>
          <div class="tile-value num ${net >= 0 ? 'positive' : 'negative'}">${net >= 0 ? '+' : '-'}${FT.money(Math.abs(net))}</div>
          <div class="tile-foot">${capped ? `of ${txPage.totalCount} transactions (first 100 counted)` : `${txPage.totalCount} transaction${txPage.totalCount === 1 ? '' : 's'}`}</div>
        </div>
      </div>
      <div class="grid grid-cols-2" style="align-items:start;">
        <div class="card">
          <div class="card-head"><h3>Budget highlights</h3><a href="javascript:void(0)" id="see-budgets" style="font-size:12.5px;font-weight:600;">See all ${FT.icon('chevronRight')}</a></div>
          <div class="card-pad" style="padding-top:14px;">
            ${topBudgets.length ? topBudgets.map(budgetRow).join('') : FT.ui.emptyState({ icon: 'target', title: 'No budgets yet', text: 'Set one from the Budgets page.' })}
          </div>
        </div>
        <div class="card">
          <div class="card-head"><h3>Recent transactions</h3><a href="javascript:void(0)" id="see-transactions" style="font-size:12.5px;font-weight:600;">See all ${FT.icon('chevronRight')}</a></div>
          <div class="card-pad" style="padding-top:14px;">
            ${recent.items.length ? recent.items.map(txRow).join('') : FT.ui.emptyState({ icon: 'list', title: 'No transactions yet', text: 'Log your first one from the Transactions page.' })}
          </div>
        </div>
      </div>`;

    FT.qs('#see-budgets', root).addEventListener('click', () => FT.router.navigate('/budgets'));
    FT.qs('#see-transactions', root).addEventListener('click', () => FT.router.navigate('/transactions'));
  }

  function budgetRow(b) {
    const pct = Math.min(100, Math.round(b.progressPercentage));
    const cls = b.progressPercentage >= 100 ? 'over' : b.progressPercentage >= 80 ? 'warn' : '';
    return `
      <div style="padding:9px 0;border-bottom:1px solid var(--border);">
        <div class="row-between" style="margin-bottom:6px;">
          <span style="font-size:13px;font-weight:600;">${FT.escapeHtml(b.categoryName)}</span>
          <span class="muted num" style="font-size:12px;">${FT.money(b.spent)} / ${FT.money(b.monthlyLimit)}</span>
        </div>
        <div class="progress-track"><div class="progress-fill ${cls}" style="width:${pct}%;"></div></div>
      </div>`;
  }

  function txRow(t) {
    const isIncome = t.type === 'Income';
    return `
      <div class="row-between" style="padding:9px 0;border-bottom:1px solid var(--border);">
        <div style="min-width:0;">
          <div style="font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:220px;">${FT.escapeHtml(t.description || t.categoryName)}</div>
          <div class="faint" style="font-size:11.5px;">${FT.date(t.date)} · ${FT.escapeHtml(t.accountName)}</div>
        </div>
        <span class="num ${isIncome ? 'amount-pos' : 'amount-neg'}" style="font-size:13px;">${isIncome ? '+' : '-'}${FT.money(t.amount)}</span>
      </div>`;
  }

  return { render };
})();
