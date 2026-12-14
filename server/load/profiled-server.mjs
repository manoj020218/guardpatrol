// Starts dist/server.js; "start" on stdin starts the V8 CPU profiler; "stop" on stdin writes load/prof/api.cpuprofile and exits.
import { Session } from 'node:inspector/promises'
import { mkdirSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const s = new Session(); s.connect()
await s.post('Profiler.enable'); await s.post('Profiler.setSamplingInterval', { interval: 200 })
process.stdin.setEncoding('utf8')
process.stdin.on('data', async (d) => {
  if (d.includes('start')) await s.post('Profiler.start')
  if (!d.includes('stop')) return
  const { profile } = await s.post('Profiler.stop')
  mkdirSync('load/prof', { recursive: true }); writeFileSync('load/prof/api.cpuprofile', JSON.stringify(profile))
  process.exit(0)
})
await import(pathToFileURL('dist/server.js').href)
