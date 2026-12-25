// Budgets: a monthly spending limit per category, with live spent/remaining progress.
window.FT = window.FT || {};
FT.views = FT.views || {};

FT.views.budgets = (() => {
  let month = FT.startOfMonth(new Date());
  let categories = [];

  function barClass(pct) { return pct >= 100 ? 'over' : pct >= 80 ? 'warn' : ''; }
  function badgeClass(pct) { return pct >= 100 ? 'badge-danger' : pct >= 80 ? 'badge-warning' : 'badge-accent'; }

  async function render(root) {
    root.innerHTML = `
      <div class="row-between" style="margin-bottom:16px;">
        <div class="field" style="max-width:220px;">
          <label for="budget-month">Month</label>
          <input class="input" id="budget-month" type="month" value="${FT.monthInput(month)}" />
        </div>
        <button class="btn btn-accent" id="add-budget">${FT.icon('plus')} Set a budget</button>
      </div>
      <div id="budget-list">${FT.ui.loadingBlock()}</div>`;

    FT.qs('#budget-month', root).addEventListener('change', (e) => { month = FT.monthFromInput(e.target.value); load(); });
    FT.qs('#add-budget', root).addEventListener('click', () => openForm());

    try {
      categories = await FT.api.categories.list();
    } catch (err) {
      FT.ui.toast(FT.ui.errorMessage(err), 'error');
    }

    await load();

    async function load() {
      const host = FT.qs('#budget-list', root);
      host.innerHTML = FT.ui.loadingBlock();
      try {
        const budgets = await FT.api.budgets.list(month.toISOString());
        renderList(budgets);
      } catch (err) {
        host.innerHTML = FT.ui.emptyState({ icon: 'target', title: 'Couldn\u2019t load budgets', text: FT.ui.errorMessage(err) });
      }
    }

    function renderList(budgets) {
      const host = FT.qs('#budget-list', root);
      if (!budgets.length) {
        host.innerHTML = FT.ui.emptyState({ icon: 'target', title: `No budgets set for ${FT.monthLabel(month)}`, text: 'Set a monthly limit per category to track spending against it.' });
        return;
      }
      const totalLimit = budgets.reduce((s, b) => s + b.monthlyLimit, 0);
      const totalSpent = budgets.reduce((s, b) => s + b.spent, 0);
      host.innerHTML = `
        <div class="grid grid-cols-3" style="margin-bottom:18px;">
          <div class="card tile"><div class="tile-label">Total budgeted</div><div class="tile-value num">${FT.money(totalLimit)}</div><div class="tile-foot">${budgets.length} categor${budgets.length === 1 ? 'y' : 'ies'}</div></div>
          <div class="card tile"><div class="tile-label">Spent so far</div><div class="tile-value num ${totalSpent > totalLimit ? 'negative' : ''}">${FT.money(totalSpent)}</div><div class="tile-foot">${FT.monthLabel(month)}</div></div>
          <div class="card tile"><div class="tile-label">Remaining</div><div class="tile-value num ${totalLimit - totalSpent < 0 ? 'negative' : 'positive'}">${FT.money(totalLimit - totalSpent)}</div><div class="tile-foot">across all budgets</div></div>
        </div>
        <div class="stack">${budgets.map(budgetCard).join('')}</div>`;
      budgets.forEach((b) => {
        FT.qs(`[data-edit="${b.id}"]`, host).addEventListener('click', () => openForm(b));
        FT.qs(`[data-del="${b.id}"]`, host).addEventListener('click', () => remove(b));
      });
    }

    function budgetCard(b) {
      const pct = Math.min(100, Math.round(b.progressPercentage));
      return `
        <div class="card card-pad">
          <div class="row-between" style="margin-bottom:10px;">
            <div class="row-between" style="gap:10px;">
              <span class="badge badge-neutral">${FT.icon('tag')} ${FT.escapeHtml(b.categoryName)}</span>
              <span class="badge ${badgeClass(b.progressPercentage)}">${Math.round(b.progressPercentage)}% used</span>
            </div>
            <div class="cell-actions">
              <button class="icon-btn" data-edit="${b.id}" title="Edit">${FT.icons.pencil}</button>
              <button class="icon-btn danger" data-del="${b.id}" title="Delete">${FT.icons.trash}</button>
            </div>
          </div>
          <div class="progress-track"><div class="progress-fill ${barClass(b.progressPercentage)}" style="width:${pct}%;"></div></div>
          <div class="row-between" style="margin-top:10px;font-size:12.5px;">
            <span class="muted num">${FT.money(b.spent)} spent of ${FT.money(b.monthlyLimit)}</span>
            <span class="num ${b.remaining < 0 ? 'amount-neg' : 'amount-pos'}">${b.remaining < 0 ? 'over by ' + FT.money(Math.abs(b.remaining)) : FT.money(b.remaining) + ' left'}</span>
          </div>
        </div>`;
    }

    async function remove(b) {
      if (!FT.ui.confirmAction(`Delete the ${FT.monthLabel(month)} budget for "${b.categoryName}"?`)) return;
      try {
        await FT.api.budgets.remove(b.id);
        FT.ui.toast('Budget deleted', 'success');
        load();
      } catch (err) {
        FT.ui.toast(FT.ui.errorMessage(err), 'error');
      }
    }

    function openForm(existing) {
      if (!categories.length) { FT.ui.toast('Create a category first', 'error'); return; }
      const isEdit = !!existing;
      FT.ui.openModal({
        title: isEdit ? `Edit ${existing.categoryName} budget` : 'Set a budget',
        bodyHtml: `
          ${isEdit ? '' : `
            <div class="field">
              <label for="bud-category">Category</label>
              <select class="input" id="bud-category">${FT.ui.optionsHtml(categories)}</select>
            </div>`}
          <div class="field">
            <label for="bud-month">Month</label>
            <input class="input" id="bud-month" type="month" value="${FT.monthInput(month)}" ${isEdit ? 'disabled' : ''} />
          </div>
          <div class="field">
            <label for="bud-limit">Monthly limit</label>
            <input class="input" id="bud-limit" type="number" min="0.01" step="0.01" required value="${isEdit ? existing.monthlyLimit : ''}" placeholder="0.00" />
          </div>`,
        footerHtml: `<button type="button" class="btn btn-ghost" id="bud-cancel">Cancel</button>
                      <button type="button" class="btn btn-accent" id="bud-save">${isEdit ? 'Save changes' : 'Set budget'}</button>`,
        onMount: (modalRoot, close) => {
          FT.qs('#bud-cancel', modalRoot).addEventListener('click', close);
          FT.qs('#bud-save', modalRoot).addEventListener('click', async () => {
            const limit = parseFloat(FT.qs('#bud-limit', modalRoot).value);
            if (!limit || limit <= 0) { FT.ui.toast('Enter a limit greater than zero', 'error'); return; }
            const targetMonth = isEdit ? month : FT.monthFromInput(FT.qs('#bud-month', modalRoot).value);
            const payload = {
              categoryId: isEdit ? existing.categoryId : FT.qs('#bud-category', modalRoot).value,
              month: targetMonth.toISOString(),
              monthlyLimit: limit,
            };
            const saveBtn = FT.qs('#bud-save', modalRoot);
            await FT.ui.withLoading(saveBtn, async () => {
              try {
                await FT.api.budgets.set(payload);
                FT.ui.toast(isEdit ? 'Budget updated' : 'Budget set', 'success');
                close();
                if (!isEdit) { month = targetMonth; FT.qs('#budget-month', root).value = FT.monthInput(month); }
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
