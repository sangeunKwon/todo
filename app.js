/**
 * 화면 렌더링과 이벤트 처리, localStorage 저장을 맡습니다.
 * 할 일 데이터를 바꾸는 규칙은 todo-core.js(window.TodoCore)에 있습니다.
 */
(function () {
  'use strict';

  const {
    MAX_TITLE_LENGTH,
    normalizeTitle,
    addTodo,
    toggleTodo,
    updateTitle,
    removeTodo,
    clearCompleted,
    filterTodos,
    countActive,
    parseFilter,
    serialize,
    deserialize,
  } = window.TodoCore;

  const STORAGE_KEY = 'git-practice.todo.v1';

  const EMPTY_MESSAGES = {
    all: '할 일이 없습니다. 위에서 새 할 일을 추가해 보세요.',
    active: '진행 중인 할 일이 없습니다.',
    completed: '완료한 할 일이 없습니다.',
  };

  // 아이콘은 고정된 문자열이라 innerHTML로 넣어도 안전합니다. 사용자 입력은 항상 textContent로 넣습니다.
  const ICONS = {
    edit:
      '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
    delete:
      '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v5M14 11v5"/></svg>',
  };

  const byId = (id) => document.getElementById(id);
  const els = {
    form: byId('new-todo-form'),
    input: byId('new-todo-input'),
    list: byId('todo-list'),
    empty: byId('empty-state'),
    footer: byId('footer'),
    count: byId('todo-count'),
    clear: byId('clear-completed'),
    filterLinks: document.querySelectorAll('[data-filter]'),
    progress: byId('progress'),
    progressBar: byId('progress-bar'),
    notice: byId('storage-notice'),
    today: byId('today'),
  };

  /** 할 일 id → 그 항목의 DOM 노드들. 바뀐 부분만 고쳐서 포커스와 클릭이 끊기지 않게 합니다. */
  const nodes = new Map();

  let todos = loadTodos();
  let filter = parseFilter(location.hash);
  let editingId = null;

  // ---------- 저장 ----------

  function loadTodos() {
    try {
      return deserialize(localStorage.getItem(STORAGE_KEY));
    } catch {
      showNotice('브라우저 저장소를 사용할 수 없습니다. 새로고침하면 목록이 사라져요.');
      return [];
    }
  }

  function saveTodos() {
    try {
      localStorage.setItem(STORAGE_KEY, serialize(todos));
      els.notice.hidden = true;
    } catch {
      showNotice('브라우저 저장소에 저장하지 못했습니다. 새로고침하면 변경 내용이 사라질 수 있어요.');
    }
  }

  function showNotice(message) {
    els.notice.textContent = message;
    els.notice.hidden = false;
  }

  function commit(nextTodos) {
    todos = nextTodos;
    saveTodos();
    render();
  }

  // ---------- 렌더링 ----------

  function render() {
    const visible = filterTodos(todos, filter);
    const visibleIds = new Set(visible.map((todo) => todo.id));
    const restoreFocus = rememberFocusInRemovedItem(visibleIds);

    for (const [id, node] of nodes) {
      if (!visibleIds.has(id)) {
        node.li.remove();
        nodes.delete(id);
      }
    }

    visible.forEach((todo, index) => {
      let node = nodes.get(todo.id);
      if (!node) {
        node = createNode(todo.id);
        nodes.set(todo.id, node);
      }
      const current = els.list.children[index];
      if (current !== node.li) els.list.insertBefore(node.li, current || null);
      updateNode(node, todo, todo.id === editingId);
    });

    if (restoreFocus) restoreFocus();
    renderSummary(visible.length);
  }

  /**
   * 포커스가 있던 항목이 사라지면(삭제, 또는 필터에서 빠짐) 키보드 사용자가 길을 잃지 않도록
   * 같은 자리의 다음 항목(없으면 입력창)으로 포커스를 옮길 함수를 돌려줍니다.
   */
  function rememberFocusInRemovedItem(visibleIds) {
    const active = document.activeElement;
    if (!active || !els.list.contains(active)) return null;

    const li = active.closest('.todo-item');
    if (!li || visibleIds.has(li.dataset.id)) return null;

    const action = active.dataset.action;
    const index = Array.prototype.indexOf.call(els.list.children, li);
    return () => {
      const items = els.list.children;
      if (items.length === 0) {
        els.input.focus();
        return;
      }
      const target = items[Math.min(index, items.length - 1)];
      const control =
        (action && target.querySelector(`[data-action="${action}"]`)) ||
        target.querySelector('.todo-toggle');
      control.focus();
    };
  }

  function createNode(id) {
    const li = document.createElement('li');
    li.className = 'todo-item';
    li.dataset.id = id;

    const check = document.createElement('label');
    check.className = 'todo-check';
    const toggle = document.createElement('input');
    toggle.type = 'checkbox';
    toggle.className = 'todo-toggle';
    toggle.dataset.action = 'toggle';
    check.append(toggle);

    const title = document.createElement('span');
    title.className = 'todo-title';

    const actions = document.createElement('div');
    actions.className = 'todo-actions';
    const editBtn = createIconButton('edit', ICONS.edit);
    const deleteBtn = createIconButton('delete', ICONS.delete);
    deleteBtn.classList.add('is-danger');
    actions.append(editBtn, deleteBtn);

    li.append(check, title, actions);
    return { li, toggle, title, editBtn, deleteBtn, editInput: null };
  }

  function createIconButton(action, svg) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'icon-btn';
    button.dataset.action = action;
    button.innerHTML = svg;
    return button;
  }

  function updateNode(node, todo, isEditing) {
    node.li.classList.toggle('is-completed', todo.completed);
    node.toggle.checked = todo.completed;

    if (node.title.textContent !== todo.title) {
      node.title.textContent = todo.title;
      node.toggle.setAttribute('aria-label', todo.title);
      node.editBtn.setAttribute('aria-label', `‘${todo.title}’ 수정`);
      node.deleteBtn.setAttribute('aria-label', `‘${todo.title}’ 삭제`);
    }

    if (isEditing && !node.editInput) openEditor(node, todo);
    else if (!isEditing && node.editInput) closeEditor(node);
  }

  function openEditor(node, todo) {
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'todo-edit';
    input.dataset.action = 'edit-input';
    input.maxLength = MAX_TITLE_LENGTH;
    input.value = todo.title;
    input.setAttribute('aria-label', '할 일 수정');

    node.editInput = input;
    node.li.classList.add('is-editing');
    node.title.after(input);
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  }

  function closeEditor(node) {
    const input = node.editInput;
    const hadFocus = document.activeElement === input;
    node.editInput = null;
    node.li.classList.remove('is-editing');
    input.remove();
    // Enter/Esc로 끝낸 경우에만 수정 버튼으로 포커스를 돌려줍니다. 다른 곳을 클릭해 끝냈다면 그대로 둡니다.
    if (hadFocus) node.editBtn.focus();
  }

  function renderSummary(visibleCount) {
    const total = todos.length;
    const active = countActive(todos);
    const done = total - active;

    els.footer.hidden = total === 0;
    els.progress.hidden = total === 0;
    els.clear.hidden = done === 0;

    setText(els.count, active === 0 ? '모든 할 일을 완료했어요!' : `남은 할 일 ${active}개`);
    setText(els.clear, `완료 항목 삭제 (${done})`);

    const percent = total === 0 ? 0 : Math.round((done / total) * 100);
    els.progressBar.style.width = `${percent}%`;
    els.progress.setAttribute('aria-valuenow', String(percent));
    els.progress.setAttribute('aria-valuetext', `${total}개 중 ${done}개 완료`);

    els.empty.hidden = visibleCount > 0;
    setText(els.empty, total === 0 ? EMPTY_MESSAGES.all : EMPTY_MESSAGES[filter]);

    els.filterLinks.forEach((link) => {
      if (link.dataset.filter === filter) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });

    document.title = active > 0 ? `(${active}) 할 일 목록` : '할 일 목록';
  }

  /** 같은 글자를 다시 넣으면 스크린 리더가 또 읽을 수 있어, 바뀐 경우에만 넣습니다. */
  function setText(element, text) {
    if (element.textContent !== text) element.textContent = text;
  }

  // ---------- 수정 ----------

  function startEdit(id) {
    if (!id || id === editingId) return;
    if (editingId !== null) finishEdit(editingId, true);
    if (!todos.some((todo) => todo.id === id)) return;
    editingId = id;
    render();
  }

  function finishEdit(id, save) {
    // 수정창이 DOM에서 빠질 때 focusout이 한 번 더 올 수 있어, 이미 끝난 수정은 무시합니다.
    if (id === null || id !== editingId) return;

    const node = nodes.get(id);
    const value = node && node.editInput ? node.editInput.value : '';
    editingId = null;

    if (save) {
      const next = updateTitle(todos, id, value); // 빈 제목이면 그대로(= 수정 취소)
      if (next !== todos) {
        todos = next;
        saveTodos();
      }
    }
    render();
  }

  // ---------- 이벤트 ----------

  function idOf(element) {
    const li = element.closest('.todo-item');
    return li ? li.dataset.id : null;
  }

  /** 한글 등 IME로 글자를 조합하는 중에 누른 키인지 확인합니다. */
  function isComposing(event) {
    return event.isComposing || event.keyCode === 229;
  }

  els.form.addEventListener('submit', (event) => {
    event.preventDefault();
    const title = normalizeTitle(els.input.value);
    els.input.value = '';
    els.input.focus();
    if (!title) return;

    // '완료' 필터에서는 새 항목이 보이지 않으므로 '전체'로 옮깁니다.
    if (filter === 'completed') {
      filter = 'all';
      location.hash = '#/';
    }
    commit(addTodo(todos, title));
  });

  // 한글 조합 중 Enter로 폼이 제출되면 마지막 글자가 입력창에 남는 문제가 있어 막습니다.
  // 조합이 끝난 뒤 이어서 오는 Enter가 정상적으로 제출합니다.
  els.input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && isComposing(event)) event.preventDefault();
  });

  els.list.addEventListener('change', (event) => {
    if (event.target.matches('.todo-toggle')) {
      commit(toggleTodo(todos, idOf(event.target)));
    }
  });

  els.list.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const id = idOf(button);
    if (button.dataset.action === 'edit') startEdit(id);
    else if (button.dataset.action === 'delete') commit(removeTodo(todos, id));
  });

  els.list.addEventListener('dblclick', (event) => {
    const title = event.target.closest('.todo-title');
    if (title) startEdit(idOf(title));
  });

  els.list.addEventListener('keydown', (event) => {
    if (!event.target.matches('.todo-edit') || isComposing(event)) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      finishEdit(idOf(event.target), true);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      finishEdit(idOf(event.target), false);
    }
  });

  // 수정 중에 다른 곳을 누르면 저장합니다.
  els.list.addEventListener('focusout', (event) => {
    if (event.target.matches('.todo-edit')) finishEdit(idOf(event.target), true);
  });

  els.clear.addEventListener('click', () => {
    commit(clearCompleted(todos));
    els.input.focus();
  });

  window.addEventListener('hashchange', () => {
    filter = parseFilter(location.hash);
    render();
  });

  // 같은 브라우저의 다른 탭에서 목록을 바꾸면 이 탭에도 반영합니다.
  window.addEventListener('storage', (event) => {
    if (event.key !== null && event.key !== STORAGE_KEY) return;
    todos = deserialize(event.newValue);
    if (editingId !== null && !todos.some((todo) => todo.id === editingId)) {
      editingId = null;
    }
    render();
  });

  // ---------- 시작 ----------

  els.input.maxLength = MAX_TITLE_LENGTH;
  els.today.textContent = new Date().toLocaleDateString('ko-KR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  });
  render();
})();
