import { lookup } from 'node:dns/promises'
import { BlockList, isIP } from 'node:net'
import { get as httpGet, type IncomingMessage } from 'node:http'
import { get as httpsGet } from 'node:https'
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib'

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
// normal desktop Chrome instead, with the same header set Chrome itself sends on a page
// load (a bare User-Agent swap isn't enough; "identity" encoding and a missing sec-ch-ua
// set are themselves bot signals some sites check for).
const BROWSER_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
  'Accept-Encoding': 'gzip, deflate, br',
  'Upgrade-Insecure-Requests': '1',
  'Sec-Fetch-Dest': 'document',
  'Sec-Fetch-Mode': 'navigate',
  'Sec-Fetch-Site': 'none',
  'Sec-Fetch-User': '?1',
  'sec-ch-ua': '"Chromium";v="131", "Not_A Brand";v="24", "Google Chrome";v="131"',
  'sec-ch-ua-mobile': '?0',
  'sec-ch-ua-platform': '"Windows"',
}

export function connect(url: URL, address: string, signal: AbortSignal, cookie?: string) {
  const get = url.protocol === 'https:' ? httpsGet : httpGet
  return new Promise<IncomingMessage>((resolve, reject) => {
    // Keep Host and TLS verification on the original name, but never resolve it again.
    get(url, {
      agent: false,
      signal,
      family: isIP(address),
      // An explicit family makes Node request just one address.
      lookup: (_, __, done) => done(null, address, isIP(address)),
      headers: cookie ? { ...BROWSER_HEADERS, Cookie: cookie } : BROWSER_HEADERS,
    }, resolve).on('error', reject)
  })
}

function decompressor(encoding: string | undefined) {
  switch ((encoding ?? '').trim().toLowerCase()) {
    case 'gzip':
      return createGunzip()
    case 'deflate':
      return createInflate()
    case 'br':
      return createBrotliDecompress()
    default:
      return null
  }
}

export async function recipePage(input: string, resolve = resolveHost, request = connect, timeoutMs = 12_000) {
  const signal = AbortSignal.timeout(timeoutMs)
  // AbortSignal.timeout's own timer keeps running even once fetchPage() already settled (there's
  // no way to cancel it short of an AbortController), so a fast request still gets a late "abort"
  // event -- on a long-lived process (this is what made it show up: scripts/try-import.mjs runs
  // many requests in one process) that would otherwise log a false "timed out" for a request that
  // actually already finished, and reject an abandoned promise nobody is still awaiting.
  let settled = false
  const timeout = new Promise<never>((_, reject) => {
    signal.addEventListener('abort', () => {
      if (settled) return
      console.error(`recipePage: timed out fetching ${input}`)
      reject(new PageError('That site took too long. Try pasting the recipe text.'))
    })
  })
  async function fetchPage() {
    let url = URL.parse(input)
    // Some sites set a cookie on the first hop, then redirect and check for it -- keyed by
    // exact hostname, not by registrable domain, so a cookie never follows to a different site.
    const cookieJar = new Map<string, string[]>()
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
      const cookie = cookieJar.get(host)?.join('; ')
      const response = await request(url, addresses[0], signal, cookie)
      try {
        const status = response.statusCode ?? 0
        const setCookie = response.headers['set-cookie']
        if (setCookie?.length) {
          const jar = cookieJar.get(host) ?? []
          for (const line of setCookie) jar.push(line.split(';')[0])
          cookieJar.set(host, jar)
        }
        if ([301, 302, 303, 307, 308].includes(status) && response.headers.location) {
          url = URL.parse(response.headers.location, url.href)
          continue
        }
        if (status < 200 || status >= 300) throw new PageError(statusMessage(status, host))
        if (Number(response.headers['content-length']) > limit) {
          console.error(`recipePage: ${host} reported a too-large content-length`)
          throw new PageError(tooBig)
        }
        const decompress = decompressor(response.headers['content-encoding'])
        const source: AsyncIterable<Buffer> = decompress ? response.pipe(decompress) : response
        const chunks: Buffer[] = []
        let size = 0
        try {
          for await (const chunk of source) {
            size += chunk.length
            if (size > limit) {
              console.error(`recipePage: ${host} streamed past the size limit`)
              throw new PageError(tooBig)
            }
            chunks.push(chunk)
          }
        } catch (error) {
          if (error instanceof PageError) throw error
          console.error(`recipePage: couldn't decompress the response from ${host}:`, error instanceof Error ? error.message : error)
          throw new PageError("Couldn't read that page. Try pasting the recipe text.")
        }
        return Buffer.concat(chunks).toString()
      } finally {
        response.destroy()
      }
    }
    console.error(`recipePage: too many redirects starting from ${input}, last at ${url?.href}`)
    throw new PageError('Too many redirects. Try pasting the recipe text.')
  }
  try {
    return await Promise.race([fetchPage(), timeout])
  } finally {
    settled = true
  }
}
