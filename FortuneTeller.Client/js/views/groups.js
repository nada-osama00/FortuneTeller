// Groups: shared households/trips. This view is the list + create; see groupDetail.js for one group.
window.FT = window.FT || {};
FT.views = FT.views || {};

FT.views.groups = (() => {
  async function render(root) {
    root.innerHTML = `
      <div class="row-between" style="margin-bottom:16px;">
        <div><h2 style="font-size:17px;">Groups</h2><p class="muted" style="font-size:13px;margin-top:2px;">Shared trips and households, with automatic debt simplification.</p></div>
        <button class="btn btn-accent" id="add-group">${FT.icon('plus')} New group</button>
      </div>
      <div id="group-list">${FT.ui.loadingBlock()}</div>`;

    FT.qs('#add-group', root).addEventListener('click', () => openForm());

    try {
      renderList(await FT.api.groups.list());
    } catch (err) {
      FT.qs('#group-list', root).innerHTML = FT.ui.emptyState({ icon: 'users', title: 'Couldn\u2019t load groups', text: FT.ui.errorMessage(err) });
    }

    function renderList(groups) {
      const host = FT.qs('#group-list', root);
      if (!groups.length) {
        host.innerHTML = FT.ui.emptyState({ icon: 'users', title: 'No groups yet', text: 'Create a group for a trip or household to start splitting shared costs.' });
        return;
      }
      host.innerHTML = `<div class="grid grid-cols-3">${groups.map(cardHtml).join('')}</div>`;
      groups.forEach((g) => FT.qs(`[data-open="${g.id}"]`, host).addEventListener('click', () => FT.router.navigate(`/groups/${g.id}`)));
    }

    function cardHtml(g) {
      const me = g.members.find((m) => m.userId === FT.session.getUser()?.id);
      return `
        <button class="card tile" data-open="${g.id}" style="text-align:left;width:100%;border:1px solid var(--border);cursor:pointer;">
          <div class="row-between" style="margin-bottom:10px;">
            <span class="badge badge-neutral">${FT.icon('users')} ${g.members.length} member${g.members.length === 1 ? '' : 's'}</span>
            ${me ? `<span class="badge ${me.role === 'Owner' ? 'badge-accent' : 'badge-neutral'}">${me.role}</span>` : ''}
          </div>
          <div class="tile-value" style="font-size:17px;">${FT.escapeHtml(g.name)}</div>
          <div class="tile-foot" style="display:flex;align-items:center;gap:4px;">Open ${FT.icon('chevronRight')}</div>
        </button>`;
    }

    function openForm() {
      FT.ui.openModal({
        title: 'New group',
        bodyHtml: `
          <div class="field">
            <label for="grp-name">Group name</label>
            <input class="input" id="grp-name" maxlength="150" required placeholder="e.g. Lisbon trip" />
          </div>
          <p class="field-hint">You'll be the owner. Add members by email once it's created.</p>`,
        footerHtml: `<button type="button" class="btn btn-ghost" id="grp-cancel">Cancel</button>
                      <button type="button" class="btn btn-accent" id="grp-save">Create group</button>`,
        onMount: (modalRoot, close) => {
          FT.qs('#grp-cancel', modalRoot).addEventListener('click', close);
          FT.qs('#grp-name', modalRoot).focus();
          FT.qs('#grp-save', modalRoot).addEventListener('click', async () => {
            const name = FT.qs('#grp-name', modalRoot).value.trim();
            if (!name) { FT.ui.toast('Name is required', 'error'); return; }
            const saveBtn = FT.qs('#grp-save', modalRoot);
            await FT.ui.withLoading(saveBtn, async () => {
              try {
                const group = await FT.api.groups.create({ name });
                FT.ui.toast('Group created', 'success');
                close();
                FT.router.navigate(`/groups/${group.id}`);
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
