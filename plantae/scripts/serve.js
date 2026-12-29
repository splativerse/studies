import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import './build.js'
const html = await readFile('dist/plantae.html')
createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
  res.end(html)
}).listen(4173, '127.0.0.1', () => console.log('http://127.0.0.1:4173'))
