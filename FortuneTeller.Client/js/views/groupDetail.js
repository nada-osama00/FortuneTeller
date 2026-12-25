// One group: its expenses (with splits), balances + debt simplification, and members.
window.FT = window.FT || {};
FT.views = FT.views || {};

FT.views.groupDetail = (() => {
  let tab = 'expenses';
  let group = null;
  let groupId = null;

  async function render(root, params) {
    groupId = params.id;
    tab = 'expenses';
    root.innerHTML = `
      <button class="btn btn-ghost btn-sm" id="back-to-groups" style="margin-bottom:14px;">${FT.icon('back')} All groups</button>
      <div id="group-detail-body">${FT.ui.loadingBlock()}</div>`;
    FT.qs('#back-to-groups', root).addEventListener('click', () => FT.router.navigate('/groups'));

    try {
      group = await FT.api.groups.get(groupId);
    } catch (err) {
      FT.qs('#group-detail-body', root).innerHTML = FT.ui.emptyState({ icon: 'users', title: 'Couldn\u2019t open this group', text: FT.ui.errorMessage(err) });
      return;
    }
    FT.setPageTitle(group.name, `${group.members.length} member${group.members.length === 1 ? '' : 's'}`);
    renderShell();
  }

  function renderShell() {
    const host = FT.qs('#group-detail-body');
    host.innerHTML = `
      <div class="tabs">
        <button class="tab-btn ${tab === 'expenses' ? 'active' : ''}" data-tab="expenses">Expenses</button>
        <button class="tab-btn ${tab === 'balances' ? 'active' : ''}" data-tab="balances">Balances</button>
        <button class="tab-btn ${tab === 'members' ? 'active' : ''}" data-tab="members">Members</button>
      </div>
      <div id="tab-body">${FT.ui.loadingBlock()}</div>`;
    FT.qsa('.tab-btn', host).forEach((btn) => btn.addEventListener('click', () => { tab = btn.dataset.tab; renderShell(); }));

    if (tab === 'expenses') renderExpenses();
    else if (tab === 'balances') renderBalances();
    else renderMembers();
  }

  function memberName(userId) {
    return group.members.find((m) => m.userId === userId)?.fullName || 'Someone';
  }
  function isMe(userId) { return userId === FT.session.getUser()?.id; }

  // ----- Expenses tab -----
  async function renderExpenses() {
    const body = FT.qs('#tab-body');
    body.innerHTML = FT.ui.loadingBlock();
    try {
      const expenses = await FT.api.groupExpenses.list(groupId);
      body.innerHTML = `
        <div class="row-between" style="margin-bottom:14px;">
          <p class="muted" style="font-size:13px;">${expenses.length} expense${expenses.length === 1 ? '' : 's'} logged</p>
          <button class="btn btn-accent" id="add-expense">${FT.icon('plus')} Add expense</button>
        </div>
        <div id="expense-list"></div>`;
      FT.qs('#add-expense').addEventListener('click', openExpenseForm);
      const listHost = FT.qs('#expense-list');
      if (!expenses.length) {
        listHost.innerHTML = FT.ui.emptyState({ icon: 'handshake', title: 'No expenses yet', text: 'Add the first shared cost for this group.' });
        return;
      }
      listHost.innerHTML = `<div class="stack">${expenses.map(expenseCard).join('')}</div>`;
    } catch (err) {
      body.innerHTML = FT.ui.emptyState({ icon: 'handshake', title: 'Couldn\u2019t load expenses', text: FT.ui.errorMessage(err) });
    }
  }

  function expenseCard(e) {
    return `
      <div class="card card-pad">
        <div class="row-between">
          <div>
            <div style="font-weight:600;">${FT.escapeHtml(e.description)}</div>
            <div class="muted" style="font-size:12.5px;margin-top:2px;">
              ${FT.date(e.date)} · paid by ${isMe(e.paidByUserId) ? 'you' : FT.escapeHtml(e.paidByName)} · <span class="badge badge-neutral">${FT.enumLabel.SplitType[e.splitType] || e.splitType}</span>
            </div>
          </div>
          <div class="tile-value num" style="font-size:18px;">${FT.money(e.amount)}</div>
        </div>
        <div style="margin-top:12px;border-top:1px solid var(--border);padding-top:10px;">
          ${e.splits.map((s) => `
            <div class="row-between" style="font-size:12.5px;padding:3px 0;">
              <span class="muted">${isMe(s.userId) ? 'You' : FT.escapeHtml(s.fullName)} owed</span>
              <span class="num">${FT.money(s.amountOwed)}</span>
            </div>`).join('')}
        </div>
      </div>`;
  }

  function openExpenseForm() {
    let splitType = 'Equal';
    FT.ui.openModal({
      title: 'Add group expense',
      wide: true,
      bodyHtml: `
        <div class="field">
          <label for="ge-desc">Description</label>
          <input class="input" id="ge-desc" maxlength="300" required placeholder="e.g. Dinner at the harbor" />
        </div>
        <div class="input-row">
          <div class="field">
            <label for="ge-amount">Total amount</label>
            <input class="input" id="ge-amount" type="number" min="0.01" step="0.01" required placeholder="0.00" />
          </div>
          <div class="field">
            <label for="ge-date">Date</label>
            <input class="input" id="ge-date" type="date" required max="${FT.dateInput(new Date().toISOString())}" value="${FT.dateInput(new Date().toISOString())}" />
          </div>
        </div>
        <div class="field">
          <label for="ge-split-type">Split</label>
          <select class="input" id="ge-split-type">
            <option value="Equal">Equal — divide evenly among selected members</option>
            <option value="Percentage">Percentage — each owes a % of the total</option>
            <option value="Exact">Exact amount — each owes a fixed amount</option>
            <option value="Shares">Shares — split proportionally by share count</option>
          </select>
        </div>
        <div class="field">
          <label>Split between</label>
          <div id="split-rows" class="stack" style="gap:8px;"></div>
          <p class="field-hint" id="split-hint"></p>
        </div>`,
      footerHtml: `<button type="button" class="btn btn-ghost" id="ge-cancel">Cancel</button>
                    <button type="button" class="btn btn-accent" id="ge-save">Add expense</button>`,
      onMount: (modalRoot, close) => {
        FT.qs('#ge-cancel', modalRoot).addEventListener('click', close);

        const renderSplitRows = () => {
          const amount = parseFloat(FT.qs('#ge-amount', modalRoot).value) || 0;
          const n = group.members.length;
          const rowsHost = FT.qs('#split-rows', modalRoot);
          rowsHost.innerHTML = group.members.map((m, i) => {
            const defaultVal = splitType === 'Percentage' ? (100 / n).toFixed(2)
              : splitType === 'Shares' ? '1'
              : splitType === 'Exact' ? (amount / n).toFixed(2)
              : '';
            return `
              <div class="split-row" data-member="${m.userId}">
                <label class="checkbox-row" style="flex:1;min-width:0;">
                  <input type="checkbox" class="split-check" checked />
                  <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${isMe(m.userId) ? 'You' : FT.escapeHtml(m.fullName)}</span>
                </label>
                ${splitType === 'Equal' ? '' : `
                  <input class="input split-value" type="number" min="0" step="0.01" style="max-width:110px;" value="${defaultVal}" />
                  <span class="faint" style="width:16px;">${splitType === 'Percentage' ? '%' : splitType === 'Shares' ? '×' : ''}</span>`}
              </div>`;
          }).join('');
          FT.qsa('.split-check, .split-value', rowsHost).forEach((el) => el.addEventListener('input', updateHint));
          updateHint();
        };

        const updateHint = () => {
          const amount = parseFloat(FT.qs('#ge-amount', modalRoot).value) || 0;
          const rows = FT.qsa('.split-row', modalRoot).filter((r) => FT.qs('.split-check', r).checked);
          const hint = FT.qs('#split-hint', modalRoot);
          if (!rows.length) { hint.textContent = 'Select at least one member.'; return; }
          if (splitType === 'Equal') { hint.textContent = `Split evenly across ${rows.length} member${rows.length === 1 ? '' : 's'}.`; return; }
          const sum = rows.reduce((s, r) => s + (parseFloat(FT.qs('.split-value', r).value) || 0), 0);
          if (splitType === 'Percentage') hint.textContent = `${sum.toFixed(2)}% of 100% assigned`;
          else if (splitType === 'Exact') hint.textContent = `${FT.money(sum)} of ${FT.money(amount)} assigned`;
          else hint.textContent = `${sum} share${sum === 1 ? '' : 's'} total`;
        };

        FT.qs('#ge-split-type', modalRoot).addEventListener('change', (e) => { splitType = e.target.value; renderSplitRows(); });
        FT.qs('#ge-amount', modalRoot).addEventListener('input', () => { if (splitType === 'Exact') renderSplitRows(); else updateHint(); });
        renderSplitRows();

        FT.qs('#ge-save', modalRoot).addEventListener('click', async () => {
          const description = FT.qs('#ge-desc', modalRoot).value.trim();
          const amount = parseFloat(FT.qs('#ge-amount', modalRoot).value);
          const dateVal = FT.qs('#ge-date', modalRoot).value;
          const rows = FT.qsa('.split-row', modalRoot).filter((r) => FT.qs('.split-check', r).checked);

          if (!description) return FT.ui.toast('Description is required', 'error');
          if (!amount || amount <= 0) return FT.ui.toast('Enter an amount greater than zero', 'error');
          if (!dateVal) return FT.ui.toast('Pick a date', 'error');
          if (!rows.length) return FT.ui.toast('Select at least one member to split between', 'error');

          const splits = rows.map((r) => ({
            userId: r.dataset.member,
            value: splitType === 'Equal' ? 0 : (parseFloat(FT.qs('.split-value', r).value) || 0),
          }));

          if (splitType === 'Percentage' && Math.abs(splits.reduce((s, x) => s + x.value, 0) - 100) > 0.01) {
            return FT.ui.toast('Percentages must add up to 100', 'error');
          }
          if (splitType === 'Exact' && Math.abs(splits.reduce((s, x) => s + x.value, 0) - amount) > 0.01) {
            return FT.ui.toast('Split amounts must add up to the total', 'error');
          }
          if (splitType === 'Shares' && splits.reduce((s, x) => s + x.value, 0) <= 0) {
            return FT.ui.toast('Total shares must be greater than zero', 'error');
          }

          const payload = { description, amount, splitType, date: new Date(dateVal + 'T12:00:00Z').toISOString(), splits };
          const saveBtn = FT.qs('#ge-save', modalRoot);
          await FT.ui.withLoading(saveBtn, async () => {
            try {
              await FT.api.groupExpenses.add(groupId, payload);
              FT.ui.toast('Expense added', 'success');
              close();
              renderExpenses();
            } catch (err) {
              FT.ui.toast(FT.ui.errorMessage(err), 'error');
            }
          });
        });
      },
    });
  }

  // ----- Balances tab -----
  async function renderBalances() {
    const body = FT.qs('#tab-body');
    body.innerHTML = FT.ui.loadingBlock();
    try {
      const balances = await FT.api.settlements.balances(groupId);
      body.innerHTML = `
        <div class="grid grid-cols-2" style="align-items:start;">
          <div class="card card-pad">
            <div class="section-title">Net balances</div>
            ${balances.map((b) => `
              <div class="member-row">
                <div class="member-id">
                  <span class="avatar">${FT.initials(b.fullName)}</span>
                  <span>${isMe(b.userId) ? 'You' : FT.escapeHtml(b.fullName)}</span>
                </div>
                <span class="balance-amount ${b.netBalance >= 0 ? 'amount-pos' : 'amount-neg'}">
                  ${b.netBalance >= 0 ? 'is owed ' : 'owes '}${FT.money(Math.abs(b.netBalance))}
                </span>
              </div>`).join('')}
            <button class="btn btn-primary btn-block" id="settle-up-btn" style="margin-top:14px;">Record a payment</button>
          </div>
          <div class="card card-pad">
            <div class="row-between" style="margin-bottom:10px;">
              <div class="section-title" style="margin-bottom:0;">Suggested settlements</div>
              <button class="btn btn-ghost btn-sm" id="simplify-btn">${FT.icon('sparkle')} Simplify debts</button>
            </div>
            <div id="simplify-result" class="stack" style="gap:8px;">
              <p class="faint" style="font-size:12.5px;">Run this to see the fewest payments that settle everyone up.</p>
            </div>
          </div>
        </div>`;

      FT.qs('#settle-up-btn').addEventListener('click', () => openSettleForm());
      FT.qs('#simplify-btn').addEventListener('click', async () => {
        const resultHost = FT.qs('#simplify-result');
        resultHost.innerHTML = FT.ui.loadingBlock();
        try {
          const suggestions = await FT.api.settlements.simplify(groupId);
          if (!suggestions.length) {
            resultHost.innerHTML = `<p class="muted" style="font-size:13px;">Everyone is already settled up.</p>`;
            return;
          }
          resultHost.innerHTML = suggestions.map((s) => `
            <div class="suggestion-row">
              <span style="font-size:13px;">
                <strong>${isMe(s.fromUserId) ? 'You' : FT.escapeHtml(s.fromUserName)}</strong> ${FT.icon('arrowRight')}
                <strong>${isMe(s.toUserId) ? 'you' : FT.escapeHtml(s.toUserName)}</strong>
              </span>
              <span class="num" style="font-weight:700;">${FT.money(s.amount)}</span>
              ${isMe(s.fromUserId) ? `<button class="btn btn-sm btn-accent" data-record-to="${s.toUserId}" data-record-amount="${s.amount}">Record</button>` : ''}
            </div>`).join('');
          suggestions.filter((s) => isMe(s.fromUserId)).forEach((s) => {
            FT.qs(`[data-record-to="${s.toUserId}"]`, resultHost).addEventListener('click', () => openSettleForm(s.toUserId, s.amount));
          });
        } catch (err) {
          resultHost.innerHTML = `<p style="color:var(--danger);font-size:13px;">${FT.escapeHtml(FT.ui.errorMessage(err))}</p>`;
        }
      });
    } catch (err) {
      body.innerHTML = FT.ui.emptyState({ icon: 'handshake', title: 'Couldn\u2019t load balances', text: FT.ui.errorMessage(err) });
    }
  }

  function openSettleForm(toUserId, amount) {
    const others = group.members.filter((m) => !isMe(m.userId));
    if (!others.length) { FT.ui.toast('No other members to settle up with', 'error'); return; }
    FT.ui.openModal({
      title: 'Record a payment',
      bodyHtml: `
        <p class="field-hint">Recorded as a payment from you. Use this once money has actually changed hands.</p>
        <div class="field">
          <label for="su-to">Paid to</label>
          <select class="input" id="su-to">${FT.ui.optionsHtml(others, { value: 'userId', label: 'fullName', selected: toUserId })}</select>
        </div>
        <div class="field">
          <label for="su-amount">Amount</label>
          <input class="input" id="su-amount" type="number" min="0.01" step="0.01" value="${amount ? amount.toFixed(2) : ''}" required />
        </div>`,
      footerHtml: `<button type="button" class="btn btn-ghost" id="su-cancel">Cancel</button>
                    <button type="button" class="btn btn-accent" id="su-save">Record payment</button>`,
      onMount: (modalRoot, close) => {
        FT.qs('#su-cancel', modalRoot).addEventListener('click', close);
        FT.qs('#su-save', modalRoot).addEventListener('click', async () => {
          const amt = parseFloat(FT.qs('#su-amount', modalRoot).value);
          if (!amt || amt <= 0) return FT.ui.toast('Enter an amount greater than zero', 'error');
          const saveBtn = FT.qs('#su-save', modalRoot);
          await FT.ui.withLoading(saveBtn, async () => {
            try {
              await FT.api.settlements.settleUp(groupId, { toUserId: FT.qs('#su-to', modalRoot).value, amount: amt });
              FT.ui.toast('Payment recorded', 'success');
              close();
              renderBalances();
            } catch (err) {
              FT.ui.toast(FT.ui.errorMessage(err), 'error');
            }
          });
        });
      },
    });
  }

  // ----- Members tab -----
  function renderMembers() {
    const body = FT.qs('#tab-body');
    body.innerHTML = `
      <div class="card card-pad" style="max-width:520px;">
        <div class="row-between" style="margin-bottom:12px;">
          <div class="section-title" style="margin-bottom:0;">${group.members.length} member${group.members.length === 1 ? '' : 's'}</div>
          <button class="btn btn-accent btn-sm" id="add-member-btn">${FT.icon('plus')} Add member</button>
        </div>
        ${group.members.map((m) => `
          <div class="member-row">
            <div class="member-id">
              <span class="avatar">${FT.initials(m.fullName)}</span>
              <div>
                <div style="font-size:13.5px;font-weight:600;">${isMe(m.userId) ? 'You' : FT.escapeHtml(m.fullName)}</div>
                <div class="faint" style="font-size:12px;">${FT.escapeHtml(m.email)}</div>
              </div>
            </div>
            <div class="row-between" style="gap:8px;">
              <span class="badge ${m.role === 'Owner' ? 'badge-accent' : 'badge-neutral'}">${m.role}</span>
              <button class="icon-btn danger" data-remove="${m.userId}" title="Remove">${FT.icons.trash}</button>
            </div>
          </div>`).join('')}
      </div>`;

    FT.qs('#add-member-btn').addEventListener('click', openAddMember);
    group.members.forEach((m) => {
      FT.qs(`[data-remove="${m.userId}"]`).addEventListener('click', async () => {
        const label = isMe(m.userId) ? 'leave this group' : `remove ${m.fullName} from this group`;
        if (!FT.ui.confirmAction(`Are you sure you want to ${label}?`)) return;
        try {
          await FT.api.groups.removeMember(groupId, m.userId);
          FT.ui.toast('Member removed', 'success');
          if (isMe(m.userId)) FT.router.navigate('/groups');
          else { group = await FT.api.groups.get(groupId); renderMembers(); }
        } catch (err) {
          FT.ui.toast(FT.ui.errorMessage(err), 'error');
        }
      });
    });
  }

  function openAddMember() {
    FT.ui.openModal({
      title: 'Add member',
      bodyHtml: `
        <div class="field">
          <label for="am-email">Email</label>
          <input class="input" id="am-email" type="email" required placeholder="teammate@example.com" />
          <p class="field-hint">They need an existing FortuneTeller account with this email.</p>
        </div>`,
      footerHtml: `<button type="button" class="btn btn-ghost" id="am-cancel">Cancel</button>
                    <button type="button" class="btn btn-accent" id="am-save">Add member</button>`,
      onMount: (modalRoot, close) => {
        FT.qs('#am-cancel', modalRoot).addEventListener('click', close);
        FT.qs('#am-email', modalRoot).focus();
        FT.qs('#am-save', modalRoot).addEventListener('click', async () => {
          const email = FT.qs('#am-email', modalRoot).value.trim();
          if (!email) return FT.ui.toast('Email is required', 'error');
          const saveBtn = FT.qs('#am-save', modalRoot);
          await FT.ui.withLoading(saveBtn, async () => {
            try {
              group = await FT.api.groups.addMember(groupId, { email });
              FT.ui.toast('Member added', 'success');
              close();
              FT.setPageTitle(group.name, `${group.members.length} member${group.members.length === 1 ? '' : 's'}`);
              renderMembers();
            } catch (err) {
              FT.ui.toast(FT.ui.errorMessage(err), 'error');
            }
          });
        });
      },
    });
  }

  return { render };
})();
