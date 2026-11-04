// Set or reset an admin's password from the command line.
// Usage: npm run admin:password -- admin@larp.bank "a-new-long-password"
import { db, flush, hashSecret, id } from './db.mjs'

const [email, password] = process.argv.slice(2)
if (!email || !password || password.length < 10) {
  console.error('Usage: npm run admin:password -- <email> <password of 10+ characters>')
  process.exit(1)
}
const e = email.toLowerCase()
let user = db.users.find((u) => u.email === e)
if (user && user.role !== 'admin') {
  console.error(`${e} is a player account, not an admin.`)
  process.exit(1)
}
if (!user) {
  user = { id: id('u'), firstName: 'Bank', lastName: 'Admin', email: e, role: 'admin', status: 'active', createdAt: new Date().toISOString() }
  db.users.push(user)
}
Object.assign(user, hashSecret(password))
flush()
console.log(`Admin password set for ${e}`)
