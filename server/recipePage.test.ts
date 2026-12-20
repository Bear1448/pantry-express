// @vitest-environment node
import { Readable } from 'node:stream'
import { createServer, type IncomingHttpHeaders, type IncomingMessage } from 'node:http'
import type { AddressInfo } from 'node:net'
import { expect, it, vi } from 'vitest'
import { connect, recipePage } from './recipePage'

const publicHost = async () => [{ address: '93.184.216.34', family: 4 }]
function page(location?: string, chunks = [Buffer.from('ok')], status?: number) {
  return Object.assign(Readable.from(chunks), {
    statusCode: status ?? (location ? 302 : 200), headers: { location },
  }) as unknown as IncomingMessage
}

it.each([
  'localhost', 'foo.LOCALHOST.', '127.1', '2130706433', '017700000001', '0x7f000001', '0.0.0.0',
  '10.1.2.3', '172.31.255.255', '192.168.1.1', '169.254.169.254', '100.64.0.1',
  '[::]', '[::1]', '[::ffff:192.168.1.1]', '[::ffff:7f00:1]', '[::10.0.0.1]',
  '[fe80::1]', '[febf::1]', '[fc00::1]', '[fd00::1]', '[ff02::1]', '[64:ff9b::a00:1]', '[2002:7f00:1::]',
])('refuses %s directly and after redirect', async (host) => {
  const request = vi.fn(async () => page('//' + host))
  await expect(recipePage('http://' + host, publicHost, request)).rejects.toThrow('public')
  await expect(recipePage('https://example.test', publicHost, request)).rejects.toThrow('public')
  expect(request).toHaveBeenCalledTimes(1)
})

it.each(['file:///a', 'ftp://example.test', 'http://user@example.test'])('rejects %s', async (url) => {
  await expect(recipePage(url, publicHost)).rejects.toThrow('public')
})

it.each(['10.0.0.1', '169.254.1.2', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1'])(
  'rejects mixed DNS answers including %s even on a later lookup of the same host', async (address) => {
    const resolve = vi.fn(publicHost).mockResolvedValueOnce(await publicHost())
      .mockResolvedValue([...await publicHost(), { address, family: address.includes(':') ? 6 : 4 }])
    const request = vi.fn(async () => page('/next'))
    await expect(recipePage('https://example.test', resolve, request)).rejects.toThrow('public')
    expect(request).toHaveBeenCalledTimes(1)
  },
)

it('checks all three hops and pins the new address each time', async () => {
  const visited: string[] = []
  const resolve = async (host: string) => [{ address: '2606:4700::' + host[0], family: 6 }]
  const result = await recipePage('https://1.test', resolve, async (_, address) => {
    visited.push(address)
    return page(visited.length === 4 ? undefined : 'https://' + (visited.length + 1) + '.test')
  })
  expect(result).toBe('ok')
  expect(visited).toEqual(['2606:4700::1', '2606:4700::2', '2606:4700::3', '2606:4700::4'])
})

it('stops before a fourth redirect', async () => {
  const request = vi.fn(async () => page('/loop'))
  await expect(recipePage('http://example.test', publicHost, request)).rejects.toThrow('redirects')
  expect(request).toHaveBeenCalledTimes(4)
})

it('includes slow DNS in the twelve second deadline', async () => {
  const controller = new AbortController()
  const timer = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(controller.signal)
  try {
    const request = vi.fn(async () => page())
    const pending = recipePage('https://example.test', () => new Promise(() => {}), request)
    expect(timer).toHaveBeenCalledWith(12_000)
    controller.abort()
    await expect(pending).rejects.toThrow('too long')
    expect(request).not.toHaveBeenCalled()
  } finally {
    timer.mockRestore()
  }
})

it('accepts a different timeout, for callers on their own budget', async () => {
  const timer = vi.spyOn(AbortSignal, 'timeout')
  try {
    await recipePage('https://example.test', publicHost, async () => page(), 5_000)
    expect(timer).toHaveBeenCalledWith(5_000)
  } finally {
    timer.mockRestore()
  }
})

it.each([
  [401, 'blocked'], [403, 'blocked'], [404, "wasn't found"], [429, 'slow down'],
  [500, 'having trouble'], [503, 'having trouble'], [418, 'status 418'],
])('gives status %i its own message, not one catch-all "blocked"', async (status, text) => {
  const request = vi.fn(async () => page(undefined, undefined, status))
  await expect(recipePage('https://example.test', publicHost, request)).rejects.toThrow(text)
})

it('reports a DNS failure as its own thing, not as an unsafe URL', async () => {
  const resolve = vi.fn(async () => { throw new Error('getaddrinfo ENOTFOUND example.test') })
  await expect(recipePage('https://example.test', resolve)).rejects.toThrow('find that site')
})

it('counts streamed bytes even without Content-Length', async () => {
  const response = page(undefined, [Buffer.alloc(2097152), Buffer.alloc(1)])
  await expect(recipePage('https://example.test', publicHost, async () => response)).rejects.toThrow('large')
  expect(response.destroyed).toBe(true)
})

it('sends a full Chrome-like header set so sites stop blocking a plain Node request', async () => {
  let received: IncomingHttpHeaders | undefined
  const server = createServer((req, res) => {
    received = req.headers
    res.end('ok')
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  try {
    const port = (server.address() as AddressInfo).port
    const response = await connect(new URL(`http://127.0.0.1:${port}/`), '127.0.0.1', AbortSignal.timeout(5000))
    response.destroy()
    expect(received?.['user-agent']).toContain('Chrome')
    expect(received?.['accept-language']).toBe('en-US,en;q=0.9')
    expect(received?.accept).toContain('text/html')
    // "identity" is itself a bot signal -- a real browser offers to decompress
    expect(received?.['accept-encoding']).toBe('gzip, deflate, br')
    expect(received?.['upgrade-insecure-requests']).toBe('1')
    expect(received?.['sec-fetch-dest']).toBe('document')
    expect(received?.['sec-fetch-mode']).toBe('navigate')
    expect(received?.['sec-ch-ua']).toContain('Chrome')
    expect(received?.['sec-ch-ua-platform']).toBe('"Windows"')
    expect(received?.cookie).toBeUndefined()
  } finally {
    server.close()
  }
})

it('sends a Cookie header with whatever was passed, and omits it otherwise', async () => {
  let received: IncomingHttpHeaders | undefined
  const server = createServer((req, res) => {
    received = req.headers
    res.end('ok')
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  try {
    const port = (server.address() as AddressInfo).port
    const url = new URL(`http://127.0.0.1:${port}/`)
    const response = await connect(url, '127.0.0.1', AbortSignal.timeout(5000), 'session=abc')
    response.destroy()
    expect(received?.cookie).toBe('session=abc')
  } finally {
    server.close()
  }
})

it('carries a Set-Cookie across a redirect to the same host', async () => {
  const requests: Array<string | undefined> = []
  const request = vi.fn(async (_url: URL, _address: string, _signal: AbortSignal, cookie?: string) => {
    requests.push(cookie)
    if (requests.length === 1) {
      return Object.assign(page('/next'), { headers: { location: '/next', 'set-cookie': ['session=abc; Path=/; HttpOnly'] } })
    }
    return page()
  })
  const result = await recipePage('https://example.test/start', publicHost, request)
  expect(result).toBe('ok')
  expect(requests).toEqual([undefined, 'session=abc'])
})

it('decompresses a gzipped response and still enforces the size limit', async () => {
  const { gzipSync } = await import('node:zlib')
  const body = gzipSync(Buffer.from('x'.repeat(100)))
  const request = vi.fn(async () =>
    Object.assign(Readable.from([body]), { statusCode: 200, headers: { 'content-encoding': 'gzip' } }) as unknown as IncomingMessage,
  )
  const result = await recipePage('https://example.test', publicHost, request)
  expect(result).toBe('x'.repeat(100))
})

it('reports a too-large decompressed body even though the compressed bytes are small', async () => {
  const { gzipSync } = await import('node:zlib')
  const body = gzipSync(Buffer.alloc(3 * 1024 * 1024, 'x'))
  const request = vi.fn(async () =>
    Object.assign(Readable.from([body]), { statusCode: 200, headers: { 'content-encoding': 'gzip' } }) as unknown as IncomingMessage,
  )
  await expect(recipePage('https://example.test', publicHost, request)).rejects.toThrow('large')
})
