'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('./todo-core.js');

function sample() {
  return [
    { id: 'a', title: '우유 사기', completed: false },
    { id: 'b', title: '운동하기', completed: true },
    { id: 'c', title: '책 읽기', completed: false },
  ];
}

test('addTodo: 앞뒤 공백을 지우고 목록 끝에 추가한다', () => {
  const before = sample();
  const after = core.addTodo(before, '  장보기  ', 'd');

  assert.equal(after.length, 4);
  assert.deepEqual(after[3], { id: 'd', title: '장보기', completed: false });
  assert.deepEqual(before, sample(), '원본 배열은 바뀌지 않는다');
});

test('addTodo: 빈 제목이면 원래 배열을 그대로 돌려준다', () => {
  const before = sample();
  assert.equal(core.addTodo(before, '', 'x'), before);
  assert.equal(core.addTodo(before, '   \t ', 'x'), before);
  assert.equal(core.addTodo(before, undefined, 'x'), before);
});

test('addTodo: id를 주지 않으면 서로 다른 id를 만든다', () => {
  const todos = core.addTodo(core.addTodo([], '하나'), '둘');
  assert.equal(typeof todos[0].id, 'string');
  assert.notEqual(todos[0].id, todos[1].id);
});

test('normalizeTitle: 최대 길이로 자르고, 문자열이 아니면 빈 문자열', () => {
  assert.equal(core.normalizeTitle('가'.repeat(500)).length, core.MAX_TITLE_LENGTH);
  assert.equal(core.normalizeTitle(42), '');
  assert.equal(core.normalizeTitle(null), '');
});

test('toggleTodo: 해당 항목만 완료 상태를 뒤집는다', () => {
  const before = sample();
  const after = core.toggleTodo(before, 'a');

  assert.equal(after[0].completed, true);
  assert.equal(after[1], before[1], '다른 항목은 같은 객체를 유지한다');
  assert.equal(before[0].completed, false, '원본 항목은 바뀌지 않는다');
  assert.equal(core.toggleTodo(after, 'a')[0].completed, false);
});

test('updateTitle: 제목을 바꾸고, 빈 제목이면 바꾸지 않는다', () => {
  const before = sample();

  assert.equal(core.updateTitle(before, 'c', '  소설 읽기 ')[2].title, '소설 읽기');
  assert.equal(core.updateTitle(before, 'c', '   '), before);
});

test('removeTodo / clearCompleted', () => {
  assert.deepEqual(core.removeTodo(sample(), 'b').map((t) => t.id), ['a', 'c']);
  assert.deepEqual(core.removeTodo(sample(), 'zzz').map((t) => t.id), ['a', 'b', 'c']);
  assert.deepEqual(core.clearCompleted(sample()).map((t) => t.id), ['a', 'c']);
});

test('filterTodos / countActive', () => {
  const todos = sample();
  assert.deepEqual(core.filterTodos(todos, 'all').map((t) => t.id), ['a', 'b', 'c']);
  assert.deepEqual(core.filterTodos(todos, 'active').map((t) => t.id), ['a', 'c']);
  assert.deepEqual(core.filterTodos(todos, 'completed').map((t) => t.id), ['b']);
  assert.deepEqual(core.filterTodos(todos, 'unknown').map((t) => t.id), ['a', 'b', 'c']);
  assert.equal(core.countActive(todos), 2);
  assert.equal(core.countActive([]), 0);
});

test('parseFilter: 주소 해시를 필터 이름으로 바꾼다', () => {
  assert.equal(core.parseFilter('#/active'), 'active');
  assert.equal(core.parseFilter('#/completed'), 'completed');
  assert.equal(core.parseFilter('#/'), 'all');
  assert.equal(core.parseFilter(''), 'all');
  assert.equal(core.parseFilter('#/constructor'), 'all');
  assert.equal(core.parseFilter(undefined), 'all');
});

test('serialize / deserialize: 저장 후 읽으면 같은 목록이다', () => {
  const todos = sample();
  assert.deepEqual(core.deserialize(core.serialize(todos)), todos);
});

test('serialize: 알 수 없는 필드는 저장하지 않는다', () => {
  const json = core.serialize([{ id: 'a', title: '할 일', completed: false, extra: 1 }]);
  assert.deepEqual(JSON.parse(json), [{ id: 'a', title: '할 일', completed: false }]);
});

test('deserialize: 깨진 데이터는 빈 목록이 된다', () => {
  assert.deepEqual(core.deserialize(null), []);
  assert.deepEqual(core.deserialize(''), []);
  assert.deepEqual(core.deserialize('not json'), []);
  assert.deepEqual(core.deserialize('{"id":"a"}'), []);
});

test('deserialize: 잘못된 항목만 골라 버린다', () => {
  const json = JSON.stringify([
    { id: 'a', title: '정상', completed: true },
    { id: 'a', title: '중복 id', completed: false },
    { id: 'b', title: '   ' },
    { id: 3, title: '숫자 id' },
    { id: '', title: '빈 id' },
    null,
    '문자열',
    { id: 'c', title: '  완료 값 없음 ', completed: 'yes' },
  ]);

  assert.deepEqual(core.deserialize(json), [
    { id: 'a', title: '정상', completed: true },
    { id: 'c', title: '완료 값 없음', completed: false },
  ]);
});
