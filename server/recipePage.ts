import { lookup } from 'node:dns/promises'
import { BlockList, isIP } from 'node:net'
import { get as httpGet, type IncomingMessage } from 'node:http'
import { get as httpsGet } from 'node:https'

const blocked = new BlockList()
for (const range of [
  '0.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10', '127.0.0.0/8', '169.254.0.0/16',
  '172.16.0.0/12', '192.0.0.0/24', '192.0.2.0/24', '192.88.99.0/24', '192.168.0.0/16',
  '198.18.0.0/15', '198.51.100.0/24', '203.0.113.0/24', '224.0.0.0/3',
]) {
  const [address, bits] = range.split('/')
  blocked.addSubnet(address, Number(bits))
}

const globalV6 = new BlockList()
globalV6.addSubnet('2000::', 3, 'ipv6')
blocked.addSubnet('2001::', 23, 'ipv6')
blocked.addSubnet('2001:db8::', 32, 'ipv6')
blocked.addSubnet('2002::', 16, 'ipv6')
blocked.addSubnet('3fff::', 20, 'ipv6')

function isPublic(address: string) {
  if (isIP(address) === 4) return !blocked.check(address)
  return isIP(address) === 6 && globalV6.check(address, 'ipv6') && !blocked.check(address, 'ipv6')
}

export class PageError extends Error {}
// Exported so callers (api/import-recipe.ts) can tell "the URL itself is bad" apart from every
// other failure, without restating the string -- that's the one case where falling back to the
// Jina reader would just be routing the same disallowed address through someone else.
export const unsafe = 'Use a public recipe link starting with http:// or https://.'
const tooBig = 'That page is too large. Try pasting the recipe text.'
const limit = 2 * 1024 * 1024

const resolveHost = (host: string) => lookup(host, { all: true })

// Vercel's logs are the only way to see what a site actually sent back, so every failure logs
// its real cause, and each gets a message that matches it instead of one catch-all "blocked".
function statusMessage(status: number, host: string): string {
  console.error(`recipePage: ${host} returned status ${status}`)
  if (status === 401 || status === 403) return 'That site blocked us. Try pasting the recipe text.'
  if (status === 404) return "That page wasn't found. Check the link, or try pasting the recipe text."
  if (status === 429) return 'That site is asking us to slow down. Try again in a bit, or paste the recipe text.'
  if (status >= 500) return 'That site is having trouble right now. Try again later, or paste the recipe text.'
  return `That site returned an error (status ${status}). Try pasting the recipe text.`
}

// A plain Node request has no User-Agent, and most recipe sites 403 that -- look like a
// normal desktop Chrome instead.
const BROWSER_HEADERS = {
  Accept: 'text/html,application/xhtml+xml,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
  'Accept-Encoding': 'identity',
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
}

export function connect(url: URL, address: string, signal: AbortSignal) {
  const get = url.protocol === 'https:' ? httpsGet : httpGet
  return new Promise<IncomingMessage>((resolve, reject) => {
    // Keep Host and TLS verification on the original name, but never resolve it again.
    get(url, {
      agent: false,
      signal,
      family: isIP(address),
      // An explicit family makes Node request just one address.
      lookup: (_, __, done) => done(null, address, isIP(address)),
      headers: BROWSER_HEADERS,
    }, resolve).on('error', reject)
  })
}

export async function recipePage(input: string, resolve = resolveHost, request = connect) {
  const signal = AbortSignal.timeout(10_000)
  const timeout = new Promise<never>((_, reject) => {
    signal.addEventListener('abort', () => {
      console.error(`recipePage: timed out fetching ${input}`)
      reject(new PageError('That site took too long. Try pasting the recipe text.'))
    })
  })
  async function fetchPage() {
    let url = URL.parse(input)
    for (let hop = 0; hop <= 3; hop++) {
      if (!url || !['http:', 'https:'].includes(url.protocol) || url.username || url.password)
        throw new PageError(unsafe)
      const host = url.hostname.replace(/^\[|\]$/g, '')
      if (/(^|\.)localhost\.*$/i.test(host)) throw new PageError(unsafe)
      let addresses: string[]
      try {
        addresses = isIP(host) ? [host] : (await resolve(host)).map((row) => row.address)
      } catch (error) {
        console.error(`recipePage: DNS lookup failed for ${host}:`, error instanceof Error ? error.message : error)
        throw new PageError("Couldn't find that site. Check the link, or try pasting the recipe text.")
      }
      if (!addresses.length || !addresses.every(isPublic)) {
        console.error(`recipePage: ${host} resolved to a non-public address`, addresses)
        throw new PageError(unsafe)
      }
      signal.throwIfAborted()
      const response = await request(url, addresses[0], signal)
      try {
        const status = response.statusCode ?? 0
        if ([301, 302, 303, 307, 308].includes(status) && response.headers.location) {
          url = URL.parse(response.headers.location, url.href)
          continue
        }
        if (status < 200 || status >= 300) throw new PageError(statusMessage(status, host))
        if (Number(response.headers['content-length']) > limit) {
          console.error(`recipePage: ${host} reported a too-large content-length`)
          throw new PageError(tooBig)
        }
        const chunks: Buffer[] = []
        let size = 0
        for await (const chunk of response) {
          size += chunk.length
          if (size > limit) {
            console.error(`recipePage: ${host} streamed past the size limit`)
            throw new PageError(tooBig)
          }
          chunks.push(chunk)
        }
        return Buffer.concat(chunks).toString()
      } finally {
        response.destroy()
      }
    }
    console.error(`recipePage: too many redirects starting from ${input}, last at ${url?.href}`)
    throw new PageError('Too many redirects. Try pasting the recipe text.')
  }
  return Promise.race([fetchPage(), timeout])
}
