// Set or reset an admin's password from the command line.
// Usage: npm run admin:password -- admin@groat.wtf "a-new-long-password"
import { db, emailHash, emailHint, hashSecret, newId, normEmail, now } from './db.mjs'

const [email, password] = process.argv.slice(2)
if (!email || !password || password.length < 10) {
  console.error('Usage: npm run admin:password -- <email> <password of 10+ characters>')
  process.exit(1)
}
const e = normEmail(email)
const { salt, hash } = hashSecret(password)
const user = db.prepare('SELECT * FROM users WHERE email_hash = ?').get(emailHash(e))
if (user && user.role !== 'admin') {
  console.error(`${e} is a player account, not an admin.`)
  process.exit(1)
}
if (user) db.prepare('UPDATE users SET secret_salt = ?, secret_hash = ?, peppered = 1 WHERE id = ?').run(salt, hash, user.id)
else
  db.prepare('INSERT INTO users (id, first_name, last_name, email_hash, email_hint, role, status, secret_salt, secret_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
    newId('u'), 'Bank', 'Admin', emailHash(e), emailHint(e), 'admin', 'active', salt, hash, now(),
  )
db.prepare('DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE email_hash = ?)').run(emailHash(e))
console.log(`Admin password set for ${e}`)
