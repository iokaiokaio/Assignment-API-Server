import { addUser, users } from '../db/db.js'

export function createUser(username, password) {
  if (
    typeof username !== 'string' ||
    username.trim().length === 0 ||
    typeof password !== 'string' ||
    password.trim().length === 0
  ) {
    return { error: 'invalid-input' }
  }

  if (users.some(user => user.username === username.trim())) {
    return { error: 'username-exists' }
  }

  return { user: addUser(username.trim(), password) }
}
