import { randomBytes, scryptSync } from 'node:crypto'
import { v4 as uuidv4 } from 'uuid'

const users = []
export function addUser(username, password) {
  const passwordSalt = randomBytes(16).toString('hex')
  const user = {
    id: uuidv4(),
    username,
    passwordSalt,
    passwordHash: scryptSync(password, passwordSalt, 64).toString('hex')
  }
  users.push(user)
  return user
}

if (process.env.TODO_USERNAME && process.env.TODO_PASSWORD) {
  addUser(process.env.TODO_USERNAME, process.env.TODO_PASSWORD)
} else if (
  !process.env.TODO_USERNAME &&
  !process.env.TODO_PASSWORD &&
  process.env.NODE_ENV !== 'production'
) {
  addUser('demo', 'demo')
}
const refreshSessions = new Map()

var todos = [
  {
    "id": uuidv4(),
    "title": "Study REST APIs",
    "description": "Read a dissertation by Roy Fielding",
    "state": "todo",
    "createdAt": Date.now(),
    "modifiedAt": Date.now()
  }
]

export { todos, users, refreshSessions }