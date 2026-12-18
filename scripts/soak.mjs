// Run from the checkout: node --import tsx scripts/soak.mjs
// Optional environment variable: SOAK_CYCLES (default 36; divisible by 3).
import { fork } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { cpus, arch, platform } from 'node:os'
import { monitorEventLoopDelay, performance } from 'node:perf_hooks'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const origin = 'http://localhost:5173'
const elapsed = () => performance.now()
const mib = (bytes) => +(bytes / (1024 ** 2)).toFixed(3)
const round = (n) => +n.toFixed(2)
const cwd = process.cwd()
const counters = Array.from({length: 4}, () => ({snapshots: [], gear: 0, private: 0}))
let nonce = 0
function measure(child, task) {
  const id = ++nonce
  return new Promise((resolve, reject) => {
    const fail = () => {clean(); reject(new Error('Server exited while measuring'))}
    const receive = (msg) => {if (msg.id === id) {clean(); resolve(msg.result)}}
    const clean = () => {child.off('message', receive); child.off('exit', fail)}
    child.on('message', receive).once('exit', fail).send({id, task})
  })
}
async function server() {
  const { setupRooms } = await import(pathToFileURL(join(cwd, 'server/src/rooms.ts')).href)
  const http = createServer()
  const rooms = setupRooms(http, [origin], Date.now, {defaultMode:'training',allowLegacy:true})
  const histogram = monitorEventLoopDelay({resolution: 5})
  histogram.enable()
  process.on('message', async ({id, task}) => {
    if (task === 'memory') {
      for (let i = 0; i < 3; i++) { global.gc(); await sleep(25) }
      const memory = process.memoryUsage()
      process.send({id, result: Object.fromEntries(Object.entries(memory).map(([k, bytes]) => [k, mib(bytes)]))})
    } else if (task === 'lag-reset') {
      histogram.reset()
      process.send({id, result: true})
    } else if (task === 'lag') {
      process.send({id, result: {p50: round(histogram.percentile(50)/1e6), p95: round(histogram.percentile(95)/1e6), max:round(histogram.max/1e6)}})
    } else if (task === 'close') {
      histogram.disable()
      await rooms.close()
      process.send({id, result: true}, () => process.disconnect())
    }
  })
  await new Promise((resolve, reject) => http.once('error', reject).listen(0, '127.0.0.1', resolve))
  process.send(http.address().port)
}
async function benchmark() {
  const started = elapsed()
  const {io} = createRequire(join(cwd, 'package.json'))('socket.io-client')
  const child = fork(fileURLToPath(import.meta.url), ['--server'], {cwd, execArgv: ['--expose-gc', '--import', 'tsx']})
  let clients = []
  const traces = []
  try {
    const [port] = await Promise.race([
      once(child, 'message'),
      once(child, 'exit').then(([code]) => {throw new Error('Server exited '+code)}),
    ])
    clients = Array.from({length: 4}, (_, i) => {
      const socket = io('http://127.0.0.1:' + port, {forceNew: true, transports: ['websocket'], reconnection: false, extraHeaders: {Origin: origin}, timeout: 3000})
      const data = counters[i]
      socket.on('snapshot', (value) => {
        data.snapshots.push({t: elapsed(), f: value.frame, bytes: Buffer.byteLength(JSON.stringify(['snapshot',value]))})
        if (value.you?.gear) data.private++
      }).on('gear', () => {data.gear++})
      return socket
    })
    await Promise.all(clients.map(c => new Promise((resolve, reject) => c.once('connect', resolve).once('connect_error', reject))))
    assert.ok(clients.every(c => c.io.engine.transport.name === 'websocket'))
    assert.equal(new Set(clients.map(c=>c.id)).size, 4)
    const send = async (c, event, value) => {
      const response = await c.timeout(3000).emitWithAck(event, value)
      assert.equal(response.ok, true, event + ': ' + response.error)
      return response.data
    }
    const host = clients[0]
    const {room} = await send(host, 'create', {nickname: 'Soak host'})
    for (const [i, c] of clients.entries()) if (i) await send(c, 'join', {code: room.code, nickname: 'Soak teammate ' + i})
    const start = async () => {
      await Promise.all(clients.map(c => send(c, 'ready', true)))
      await send(host, 'start', null)
    }
    const reset = () => send(host, 'lobby', null)
    await measure(child, 'lag-reset')
    await start()
    await sleep(5650)
    const steady = counters.map(({snapshots,gear,private: personal}) => {
      const selected = snapshots.filter(s => s.f >= 8)
      assert.ok(selected.length > 10)
      const first = selected[0], last = selected.at(-1)
      const seconds = (last.t-first.t)/1000
      return {
        samples: selected.length,
        snapshotsHz: round((selected.length-1)/seconds),
        frameDeltaHz: round((last.f-first.f)/seconds),
        applicationSnapshotBytesMean: round(selected.reduce((sum,s)=>sum+s.bytes,0)/selected.length),
        applicationSnapshotBytesMax: Math.max(...selected.map(s=>s.bytes)),
        individualGearEvents: gear,
        snapshotsWithPrivateGear: personal,
      }
    })
    const lag = await measure(child, 'lag')
    await reset()
    const cycles = Number(process.env.SOAK_CYCLES ?? 36)
    assert.ok(Number.isInteger(cycles) && cycles > 0 && cycles % 3 === 0)
    const cycleMs = 900
    let maxCycleMs = 0, lateFirstFrame = 0
    async function cycle() {
      const began = elapsed()
      const offsets = counters.map(c=>c.snapshots.length)
      await start()
      const deadline = elapsed()+2500
      while(counters.some((c,i)=>c.snapshots.length-offsets[i]<2) && elapsed()<deadline) await sleep(25)
      for (const [i,{snapshots}] of counters.entries()) {
        const frames = snapshots.slice(offsets[i]).map(s=>s.f)
        assert.ok(frames.length >= 2, 'missing snapshots in restarted match on seat '+i+': '+frames.join(','))
        if(frames[0]!==2) lateFirstFrame++
        assert.ok(frames[0]<=12, 'restarted match did not reset to initial simulation frames; first '+frames[0])
        assert.ok(frames.every((frame,index) => !index || frame > frames[index-1]), 'out-of-order frames in same match')
      }
      await reset()
      maxCycleMs = Math.max(maxCycleMs,elapsed()-began)
      await sleep(Math.max(0,cycleMs-(elapsed()-began)))
    }
    for (let i = 0; i < 6; i++) await cycle()
    traces.push({cycles: 0, ...await measure(child, 'memory')})
    for (let n = 1; n <= cycles; n++) {
      await cycle()
      if (n % (cycles / 3) === 0) traces.push({cycles: n, ...await measure(child, 'memory')})
    }
    console.log(JSON.stringify({node:process.version, platform:platform(), arch:arch(), hostCpu:cpus()[0]?.model,
      durationSeconds:round((elapsed()-started)/1000), clients:clients.length,
      steady, eventLoopDelayMs:lag, warmupCycles:6, targetCycleMs:cycleMs, maxActiveCycleMs:round(maxCycleMs), lateFirstFrame, traces,
      heapUsedDeltaMiB:round(traces.at(-1).heapUsed-traces[0].heapUsed),
      rssDeltaMiB:round(traces.at(-1).rss-traces[0].rss),
    }, null, 2))
  } finally {
    clients.forEach(c => c.close())
    if (child.connected) await measure(child, 'close').catch(()=>child.kill())
  }
}
await (process.argv.includes('--server') ? server() : benchmark())
