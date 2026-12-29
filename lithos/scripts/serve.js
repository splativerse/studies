import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import './build.js'
const page = await readFile('dist/lithos.html')
createServer((_, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
  res.end(page)
}).listen(4174, '127.0.0.1', () => console.log('http://127.0.0.1:4174'))
