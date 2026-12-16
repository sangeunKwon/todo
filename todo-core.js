/**
 * 할 일 목록의 순수 로직입니다. DOM이나 저장소에 의존하지 않습니다.
 *
 * - 브라우저에서는 window.TodoCore 로 사용합니다.
 * - Node에서는 require('./todo-core.js') 로 불러와 테스트합니다.
 *
 * 모든 함수는 입력 배열을 바꾸지 않고 새 배열을 돌려줍니다.
 * 할 일 하나의 모양: { id: string, title: string, completed: boolean }
 */
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.TodoCore = api;
  }
})(globalThis, function () {
  'use strict';

  const MAX_TITLE_LENGTH = 200;
  const FILTERS = Object.freeze(['all', 'active', 'completed']);

  /** 앞뒤 공백을 지우고 최대 길이로 자릅니다. 문자열이 아니면 빈 문자열입니다. */
  function normalizeTitle(value) {
    if (typeof value !== 'string') return '';
    return value.trim().slice(0, MAX_TITLE_LENGTH).trim();
  }

  function createId() {
    const cryptoApi = globalThis.crypto;
    if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
      return cryptoApi.randomUUID();
    }
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }

  /** 목록 끝에 새 할 일을 추가합니다. 제목이 비어 있으면 원래 배열을 그대로 돌려줍니다. */
  function addTodo(todos, title, id = createId()) {
    const text = normalizeTitle(title);
    if (!text) return todos;
    return [...todos, { id, title: text, completed: false }];
  }

  function toggleTodo(todos, id) {
    return todos.map((todo) =>
      todo.id === id ? { ...todo, completed: !todo.completed } : todo
    );
  }

  /** 제목을 바꿉니다. 새 제목이 비어 있으면 원래 배열을 그대로 돌려줍니다(수정 취소). */
  function updateTitle(todos, id, title) {
    const text = normalizeTitle(title);
    if (!text) return todos;
    return todos.map((todo) => (todo.id === id ? { ...todo, title: text } : todo));
  }

  function removeTodo(todos, id) {
    return todos.filter((todo) => todo.id !== id);
  }

  function clearCompleted(todos) {
    return todos.filter((todo) => !todo.completed);
  }

  function filterTodos(todos, filter) {
    if (filter === 'active') return todos.filter((todo) => !todo.completed);
    if (filter === 'completed') return todos.filter((todo) => todo.completed);
    return todos.slice();
  }

  function countActive(todos) {
    return todos.reduce((count, todo) => count + (todo.completed ? 0 : 1), 0);
  }

  /** '#/active' 같은 주소 해시를 필터 이름으로 바꿉니다. 모르는 값은 'all'입니다. */
  function parseFilter(hash) {
    const name = String(hash || '').replace(/^#\/?/, '');
    return FILTERS.includes(name) ? name : 'all';
  }

  function serialize(todos) {
    return JSON.stringify(
      todos.map(({ id, title, completed }) => ({ id, title, completed }))
    );
  }

  /**
   * 저장된 JSON을 읽습니다. 형식이 잘못된 데이터는 버리고,
   * 잘못된 항목(빈 제목, 문자열이 아닌 id, 중복 id)은 건너뜁니다.
   */
  function deserialize(json) {
    if (typeof json !== 'string' || json === '') return [];

    let data;
    try {
      data = JSON.parse(json);
    } catch {
      return [];
    }
    if (!Array.isArray(data)) return [];

    const seen = new Set();
    const todos = [];
    for (const item of data) {
      if (!item || typeof item !== 'object') continue;
      if (typeof item.id !== 'string' || item.id === '' || seen.has(item.id)) continue;
      const title = normalizeTitle(item.title);
      if (!title) continue;
      seen.add(item.id);
      todos.push({ id: item.id, title, completed: item.completed === true });
    }
    return todos;
  }

  return Object.freeze({
    MAX_TITLE_LENGTH,
    FILTERS,
    normalizeTitle,
    createId,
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
  });
});
