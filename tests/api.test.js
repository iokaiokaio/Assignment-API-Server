import { after, afterEach, before, beforeEach, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import supertest from 'supertest'
import app from '../src/app.js'
import { addUser, users } from '../src/db/db.js'

let createdTodoIds = []
let accessToken
const testPassword = 'api-test-password'
let testUser

function request(app) {
  const client = supertest(app)
  return {
    get(path) {
      return client.get(path).set('Authorization', `Bearer ${accessToken}`)
    },
    post(path) {
      return client.post(path).set('Authorization', `Bearer ${accessToken}`)
    },
    put(path) {
      return client.put(path).set('Authorization', `Bearer ${accessToken}`)
    },
    delete(path) {
      return client.delete(path).set('Authorization', `Bearer ${accessToken}`)
    }
  }
}

before(async () => {
  testUser = addUser('api-test-user', testPassword)
  const response = await supertest(app)
    .post('/login')
    .send({ username: testUser.username, password: testPassword })
    .expect(200)
  accessToken = response.body.accessToken
})

after(() => {
  const userIndex = users.indexOf(testUser)
  if (userIndex !== -1) {
    users.splice(userIndex, 1)
  }
})

beforeEach(() => {
  createdTodoIds = []
})

afterEach(async () => {
  await Promise.all(
    createdTodoIds.map(id => request(app).delete(`/todos/${id}`))
  )
})

async function createTodo(title = 'Integration test todo') {
  const response = await request(app)
    .post('/todos')
    .send({ title, description: 'Created by an API integration test' })

  assert.equal(response.status, 201)
  if (response.body.id) {
    createdTodoIds.push(response.body.id)
  }

  return response
}

describe('GET /todos', () => {
  test('responds with 200 and a JSON array', async () => {
    const response = await request(app)
      .get('/todos')
      .expect('Content-Type', /json/i)
      .expect(200)

    assert.ok(Array.isArray(response.body))
    assert.ok(response.body.some(todo => todo.title === 'Study REST APIs'))
  })

  test('returns filtered CSV when the client requests text/csv', async () => {
    const created = await createTodo('Task, "quoted"')
    await request(app)
      .put(`/todos/${created.body.id}`)
      .send({
        title: created.body.title,
        description: created.body.description,
        state: 'done'
      })
      .expect(200)

    const response = await request(app)
      .get('/todos')
      .query({ state: 'done' })
      .set('Accept', 'text/csv')
      .expect('Content-Type', /text\/csv/i)
      .expect(200)

    assert.ok(response.text.startsWith('id,title,description,state,createdAt,modifiedAt\r\n'))
    assert.ok(response.text.includes('"Task, ""quoted"""'))
    assert.ok(response.text.includes(',done,'))
    assert.ok(!response.text.includes('Study REST APIs'))
  })

  test('responds with 400 for an invalid state filter', async () => {
    await request(app)
      .get('/todos')
      .query({ state: 'invalid' })
      .set('Accept', 'text/csv')
      .expect(400)
  })

  test('responds with 406 when no supported response format is accepted', async () => {
    await request(app)
      .get('/todos')
      .set('Accept', 'application/xml')
      .expect(406)
  })
})

describe('GET /todos/:id', () => {
  test('responds with 200 and the matching todo', async () => {
    const todos = await request(app).get('/todos').expect(200)
    const expectedTodo = todos.body.find(todo => todo.title === 'Study REST APIs')

    assert.ok(expectedTodo, 'The seeded todo should exist')

    const response = await request(app)
      .get(`/todos/${expectedTodo.id}`)
      .expect('Content-Type', /json/i)
      .expect(200)

    assert.deepStrictEqual(response.body, expectedTodo)
  })

  test('responds with 404 for a todo that does not exist', async () => {
    await request(app)
      .get('/todos/nonexistent-todo-id')
      .expect(404)
  })
})

describe('GET /todos/state', () => {
  test('returns todos matching a valid state', async () => {
    const response = await request(app)
      .get('/todos/state')
      .query({ state: 'todo' })
      .expect('Content-Type', /json/i)
      .expect(200)

    assert.ok(Array.isArray(response.body))
    assert.ok(response.body.every(todo => todo.state === 'todo'))
  })

  test('responds with 400 when the state is missing or invalid', async () => {
    await request(app).get('/todos/state').expect(400)
    await request(app)
      .get('/todos/state')
      .query({ state: 'invalid' })
      .expect(400)
  })
})

describe('POST /todos', () => {
  test('creates a todo and responds with 201 and the created object', async () => {
    const response = await createTodo()

    assert.match(response.headers['content-type'], /json/i)
    assert.equal(response.body.title, 'Integration test todo')
    assert.equal(response.body.description, 'Created by an API integration test')
    assert.equal(response.body.state, 'todo')
    assert.ok(response.body.id)
    assert.equal(typeof response.body.createdAt, 'number')
    assert.equal(typeof response.body.modifiedAt, 'number')
  })
})

describe('PUT /todos/:id', () => {
  test('updates an existing todo', async () => {
    const created = await createTodo()

    const response = await request(app)
      .put(`/todos/${created.body.id}`)
      .send({
        title: 'Updated integration test todo',
        description: 'Updated by an API integration test',
        state: 'doing'
      })
      .expect('Content-Type', /json/i)
      .expect(200)

    assert.equal(response.body.id, created.body.id)
    assert.equal(response.body.title, 'Updated integration test todo')
    assert.equal(response.body.description, 'Updated by an API integration test')
    assert.equal(response.body.state, 'doing')
  })

  test('responds with 404 for a todo that does not exist', async () => {
    await request(app)
      .put('/todos/nonexistent-todo-id')
      .send({ title: 'Missing', description: 'Missing', state: 'todo' })
      .expect(404)
  })
})

describe('DELETE /todos/:id', () => {
  test('deletes an existing todo', async () => {
    const created = await createTodo()

    await request(app)
      .delete(`/todos/${created.body.id}`)
      .expect(200)

    await request(app)
      .get(`/todos/${created.body.id}`)
      .expect(404)
  })

  test('responds with 404 for a todo that does not exist', async () => {
    await request(app)
      .delete('/todos/nonexistent-todo-id')
      .expect(404)
  })
})

describe('JWT authentication', () => {
  if (
    process.env.NODE_ENV !== 'production' &&
    !process.env.TODO_USERNAME &&
    !process.env.TODO_PASSWORD
  ) {
    test('provides a development-only demo account', async () => {
      const response = await supertest(app)
        .post('/login')
        .send({ username: 'demo', password: 'demo' })
        .expect(200)

      assert.ok(response.body.accessToken)
    })
  }

  test('requires an access token for todo and documentation endpoints', async () => {
    await supertest(app).get('/todos').expect(401)
    await supertest(app).get('/doc/openapi.yaml').expect(401)
  })

  test('allows the index without an access token', async () => {
    await supertest(app).get('/').expect(200)
  })

  test('returns an access token and an HTTP-only refresh cookie on login', async () => {
    const response = await supertest(app)
      .post('/login')
      .send({ username: testUser.username, password: testPassword })
      .expect(200)

    assert.equal(response.body.tokenType, 'Bearer')
    assert.equal(response.body.expiresIn, 900)
    assert.ok(response.body.accessToken)
    assert.match(response.headers['set-cookie'][0], /HttpOnly/i)
    assert.match(response.headers['set-cookie'][0], /refreshToken=/)
  })

  test('rotates refresh tokens and rejects reuse of the previous token', async () => {
    const login = await supertest(app)
      .post('/login')
      .send({ username: testUser.username, password: testPassword })
      .expect(200)
    const oldCookie = login.headers['set-cookie'][0].split(';')[0]

    const refreshed = await supertest(app)
      .post('/refresh')
      .set('Cookie', oldCookie)
      .expect(200)

    assert.ok(refreshed.body.accessToken)
    assert.notEqual(refreshed.body.accessToken, login.body.accessToken)
    await supertest(app)
      .post('/refresh')
      .set('Cookie', oldCookie)
      .expect(401)
  })

  test('logout invalidates the refresh token', async () => {
    const login = await supertest(app)
      .post('/login')
      .send({ username: testUser.username, password: testPassword })
      .expect(200)
    const cookie = login.headers['set-cookie'][0].split(';')[0]

    await supertest(app)
      .post('/logout')
      .set('Cookie', cookie)
      .expect(204)
    await supertest(app)
      .post('/refresh')
      .set('Cookie', cookie)
      .expect(401)
  })

  test('creates a protected user without returning the password', async () => {
    await supertest(app)
      .post('/users')
      .send({ username: 'unauthorized-user', password: 'secret' })
      .expect(401)
    await request(app)
      .post('/users')
      .send({ username: '', password: 'secret' })
      .expect(400)

    const username = `created-user-${Date.now()}`
    let createdUser
    try {
      const response = await request(app)
        .post('/users')
        .send({ username, password: 'new-user-password' })
        .expect(201)

      assert.equal(response.body.username, username)
      assert.ok(response.body.id)
      assert.equal(response.body.password, undefined)
      assert.equal(response.body.passwordHash, undefined)

      createdUser = users.find(user => user.username === username)
      assert.ok(createdUser)
      assert.equal(typeof createdUser.passwordHash, 'string')

      await request(app)
        .post('/users')
        .send({ username, password: 'another-password' })
        .expect(409)

      const login = await supertest(app)
        .post('/login')
        .send({ username, password: 'new-user-password' })
        .expect(200)
      assert.ok(login.body.accessToken)
    } finally {
      if (createdUser) {
        users.splice(users.indexOf(createdUser), 1)
      }
    }
  })

  test('limits repeated login attempts', async () => {
    const responses = await Promise.all(
      Array.from({ length: 20 }, () => supertest(app)
        .post('/login')
        .send({ username: 'invalid', password: 'invalid' }))
    )

    assert.ok(responses.some(response => response.status === 429))
  })
})
