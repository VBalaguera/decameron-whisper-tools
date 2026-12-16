import { spawn } from 'node:child_process'
import { connect } from 'node:net'

const CHOSEN_PORT = process.env.DECAMERON_PORT || '8000'
const SERVER_PORT = Number(CHOSEN_PORT)
const LAST_PORT = 65535
const PAGE_PORT = 5173
const ATTEMPTS = 20

const answers = (port, host) => {
  return new Promise((resolve) => {
    const socket = connect({ port, host })
    const finish = (result) => {
      socket.destroy()
      resolve(result)
    }
    socket.once('connect', () => finish(true))
    socket.once('error', () => finish(false))
  })
}

const isBusy = async (port) => {
  const results = await Promise.all([answers(port, '127.0.0.1'), answers(port, '::1')])
  return results.includes(true)
}

const freePort = async (first, last) => {
  for (let port = first; port <= last; port++) {
    if (!(await isBusy(port))) return port
  }
  return null
}

const stop = (message) => {
  console.error(message)
  process.exit(1)
}

if (!/^\d+$/.test(CHOSEN_PORT) || SERVER_PORT < 1 || SERVER_PORT > LAST_PORT) {
  stop(`DECAMERON_PORT tiene que ser un número entre 1 y ${LAST_PORT}, no «${CHOSEN_PORT}».`)
}

if (await isBusy(PAGE_PORT)) {
  stop(
    `El puerto ${PAGE_PORT} está ocupado por otro programa, o Decameron ya está en marcha. ` +
      'Ciérralo y vuelve a intentarlo: la lista guardada solo se ve en esa dirección.',
  )
}

const last = Math.min(SERVER_PORT + ATTEMPTS - 1, LAST_PORT)
const port = await freePort(SERVER_PORT, last)
if (port === null) stop(`No hay ningún puerto libre entre el ${SERVER_PORT} y el ${last}.`)
if (port !== SERVER_PORT) console.log(`Puerto ${SERVER_PORT} ocupado: se usa el ${port}.`)

const child = spawn('concurrently --kill-others --names servidor,web "decameron-web" "vite"', {
  stdio: 'inherit',
  shell: true,
  env: { ...process.env, DECAMERON_PORT: String(port) },
})
process.on('SIGINT', () => {})
process.on('SIGTERM', () => child.kill('SIGTERM'))
child.on('exit', (code) => process.exit(code ?? 1))
