// Categories: user-defined spending labels used by transactions and budgets.
window.FT = window.FT || {};
FT.views = FT.views || {};

FT.views.categories = (() => {
  async function render(root) {
    root.innerHTML = `
      <div class="row-between" style="margin-bottom:16px;">
        <div><h2 style="font-size:17px;">Categories</h2><p class="muted" style="font-size:13px;margin-top:2px;">Group transactions and set per-category budgets.</p></div>
        <button class="btn btn-accent" id="add-cat">${FT.icon('plus')} New category</button>
      </div>
      <div id="cat-list">${FT.ui.loadingBlock()}</div>`;

    FT.qs('#add-cat', root).addEventListener('click', () => openForm());

    try {
      renderList(await FT.api.categories.list());
    } catch (err) {
      FT.qs('#cat-list', root).innerHTML = FT.ui.emptyState({ icon: 'tag', title: 'Couldn\u2019t load categories', text: FT.ui.errorMessage(err) });
    }

    function renderList(categories) {
      const host = FT.qs('#cat-list', root);
      if (!categories.length) {
        host.innerHTML = FT.ui.emptyState({ icon: 'tag', title: 'No categories yet', text: 'Create categories like Groceries or Rent to organize transactions.' });
        return;
      }
      host.innerHTML = `
        <div class="table-wrap"><table class="data-table">
          <thead><tr><th>Name</th><th style="width:110px;"></th></tr></thead>
          <tbody>${categories.map((c) => `
            <tr>
              <td><span class="badge badge-accent">${FT.icon('tag')} ${FT.escapeHtml(c.name)}</span></td>
              <td><div class="cell-actions">
                <button class="icon-btn" data-edit="${c.id}" title="Edit">${FT.icons.pencil}</button>
                <button class="icon-btn danger" data-del="${c.id}" title="Delete">${FT.icons.trash}</button>
              </div></td>
            </tr>`).join('')}</tbody>
        </table></div>`;
      categories.forEach((c) => {
        FT.qs(`[data-edit="${c.id}"]`, host).addEventListener('click', () => openForm(c));
        FT.qs(`[data-del="${c.id}"]`, host).addEventListener('click', () => remove(c));
      });
    }

    async function remove(cat) {
      if (!FT.ui.confirmAction(`Delete category "${cat.name}"?`)) return;
      try {
        await FT.api.categories.remove(cat.id);
        FT.ui.toast('Category deleted', 'success');
        render(root);
      } catch (err) {
        FT.ui.toast(FT.ui.errorMessage(err), 'error');
      }
    }

    function openForm(existing) {
      const isEdit = !!existing;
      FT.ui.openModal({
        title: isEdit ? 'Edit category' : 'New category',
        bodyHtml: `
          <div class="field">
            <label for="cat-name">Name</label>
            <input class="input" id="cat-name" maxlength="100" required value="${isEdit ? FT.escapeHtml(existing.name) : ''}" placeholder="e.g. Groceries" />
          </div>`,
        footerHtml: `<button type="button" class="btn btn-ghost" id="cat-cancel">Cancel</button>
                      <button type="button" class="btn btn-accent" id="cat-save">${isEdit ? 'Save changes' : 'Add category'}</button>`,
        onMount: (modalRoot, close) => {
          FT.qs('#cat-cancel', modalRoot).addEventListener('click', close);
          FT.qs('#cat-name', modalRoot).focus();
          const submit = async () => {
            const name = FT.qs('#cat-name', modalRoot).value.trim();
            if (!name) { FT.ui.toast('Name is required', 'error'); return; }
            const saveBtn = FT.qs('#cat-save', modalRoot);
            await FT.ui.withLoading(saveBtn, async () => {
              try {
                if (isEdit) await FT.api.categories.update(existing.id, { name });
                else await FT.api.categories.create({ name });
                FT.ui.toast(isEdit ? 'Category updated' : 'Category added', 'success');
                close();
                render(root);
              } catch (err) {
                FT.ui.toast(FT.ui.errorMessage(err), 'error');
              }
            });
          };
          FT.qs('#cat-save', modalRoot).addEventListener('click', submit);
          FT.qs('#cat-name', modalRoot).addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
        },
      });
    }
  }

  return { render };
})();
