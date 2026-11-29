import { afterEach, beforeEach, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import {
  createTodo,
  deleteTodo,
  getTodoById,
  getTodos,
  getTodosbyState,
  updateTodo
} from '../src/services/todos.js'
import { createUser } from '../src/services/users.js'
import { users } from '../src/db/db.js'
import { verifyUserPassword } from '../src/services/auth.js'

let createdTodoIds = []
let createdUserIds = []

beforeEach(() => {
  createdTodoIds = []
  createdUserIds = []
})

afterEach(() => {
  createdTodoIds.forEach(id => deleteTodo(id))
  createdUserIds.forEach(id => {
    const userIndex = users.findIndex(user => user.id === id)
    if (userIndex !== -1) {
      users.splice(userIndex, 1)
    }
  })
})

function makeTodo(title = 'Unit test todo', description = 'Created in a unit test') {
  const todo = createTodo(title, description)
  createdTodoIds.push(todo.id)
  return todo
}

function makeUser(username = 'unit-test-user', password = 'unit-test-password') {
  const result = createUser(username, password)
  assert.ok(result.user)
  createdUserIds.push(result.user.id)
  return result.user
}

describe('Todo queries', () => {
  test('gets all todos', () => {
    const todos = getTodos()

    assert.ok(Array.isArray(todos))
    assert.ok(todos.some(todo => todo.title === 'Study REST APIs'))
  })

  test('gets a todo by id', () => {
    const expectedTodo = makeTodo()

    assert.equal(getTodoById(expectedTodo.id), expectedTodo)
  })

  test('gets todos by state', () => {
    const expectedTodo = makeTodo()
    const todos = getTodosbyState('todo')

    assert.ok(Array.isArray(todos))
    assert.ok(todos.includes(expectedTodo))
    assert.ok(todos.every(todo => todo.state === 'todo'))
  })

  test('returns undefined for a missing todo id', () => {
    assert.equal(getTodoById('missing-todo-id'), undefined)
  })
})

describe('Todo creation and updates', () => {
  test('creates a todo', () => {
    const todo = makeTodo()

    assert.equal(getTodoById(todo.id), todo)
    assert.equal(todo.title, 'Unit test todo')
    assert.equal(todo.description, 'Created in a unit test')
    assert.equal(todo.state, 'todo')
  })

  test('updates an existing todo', () => {
    const todo = makeTodo()

    const updatedTodo = updateTodo(
      todo.id,
      'Updated unit test todo',
      'Updated in a unit test',
      'doing'
    )

    assert.equal(updatedTodo, todo)
    assert.equal(todo.title, 'Updated unit test todo')
    assert.equal(todo.description, 'Updated in a unit test')
    assert.equal(todo.state, 'doing')
  })

  test('returns null when updating a missing todo', () => {
    const todo = updateTodo(
      'missing-todo-id',
      'Missing todo',
      'Should not be updated',
      'doing'
    )

    assert.equal(todo, null)
  })
})

describe('Todo deletion', () => {
  test('deletes an existing todo', () => {
    const todo = makeTodo()

    assert.equal(deleteTodo(todo.id), true)
    assert.equal(getTodoById(todo.id), undefined)
  })

  test('returns false when deleting a missing todo', () => {
    assert.equal(deleteTodo('missing-todo-id'), false)
  })
})

describe('User services', () => {
  test('creates a user with a hashed password', () => {
    const user = makeUser('  unit-test-user  ')

    assert.equal(user.username, 'unit-test-user')
    assert.equal(user.password, undefined)
    assert.notEqual(user.passwordHash, 'unit-test-password')
    assert.equal(verifyUserPassword(user, 'unit-test-password'), true)
  })

  test('rejects missing credentials and duplicate usernames', () => {
    const user = makeUser()

    assert.deepEqual(createUser(' ', 'password'), { error: 'invalid-input' })
    assert.deepEqual(createUser('another-user', ' '), { error: 'invalid-input' })
    assert.deepEqual(
      createUser(user.username, 'another-password'),
      { error: 'username-exists' }
    )
  })

  test('rejects incorrect or non-string passwords', () => {
    const user = makeUser()

    assert.equal(verifyUserPassword(user, 'wrong-password'), false)
    assert.equal(verifyUserPassword(user, undefined), false)
  })
})
