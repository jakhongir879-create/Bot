// Fresh database for every e2e run (local Postgres only).
import pg from 'pg'
const url = new URL(process.env.DATABASE_URL)
const name = url.pathname.slice(1)
if (!/_e2e$/.test(name)) throw new Error('refusing to reset a non-e2e database')
url.pathname = '/postgres'
const c = new pg.Client({ connectionString: url.toString() })
await c.connect()
await c.query(`drop database if exists ${name} with (force)`)
await c.query(`create database ${name}`)
await c.end()
