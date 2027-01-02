import { ApiError, toApiError } from './errors'

const BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? ''
const PREFIX = `${BASE}/api/v1`

/** The access token lives only in memory, never in localStorage. */
let accessToken: string | null = null

export function setAccessToken(token: string | null) {
  accessToken = token
}

export function getAccessToken() {
  return accessToken
}

interface AuthHooks {
  /** Obtains a new access token via the refresh cookie, or null if the session is gone. */
  refresh: () => Promise<string | null>
  onSessionLost: () => void
}

let hooks: AuthHooks | null = null

export function configureAuthHooks(next: AuthHooks | null) {
  hooks = next
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  /** Attach the access token and refresh once on 401. Off for the auth endpoints themselves. */
  auth?: boolean
  signal?: AbortSignal
  /** The Accept header. JSON unless a file is being downloaded. */
  accept?: string
  /** Extra request headers, for example the id of this browser tab. */
  headers?: Record<string, string>
}

async function send(path: string, options: RequestOptions): Promise<Response> {
  const headers: Record<string, string> = {
    Accept: options.accept ?? 'application/json',
    ...options.headers,
  }
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  if (options.auth !== false && accessToken) headers.Authorization = `Bearer ${accessToken}`
  try {
    return await fetch(`${PREFIX}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      credentials: 'include',
      signal: options.signal,
    })
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === 'AbortError') throw cause
    throw new ApiError({ status: 0, message: 'Cannot reach the server. Check your connection.' })
  }
}

/** Runs a request, and once more after a silent token refresh if the first answer was 401. */
async function withRefresh(
  run: () => Promise<Response>,
  options: { auth?: boolean },
): Promise<Response> {
  let response = await run()
  // One silent refresh and one retry; a second 401 ends the session.
  if (response.status === 401 && options.auth !== false && hooks) {
    const token = await hooks.refresh()
    if (token) {
      response = await run()
    }
    if (!token || response.status === 401) {
      hooks.onSessionLost()
    }
  }
  return response
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const response = await withRefresh(() => send(path, options), options)
  if (!response.ok) throw await toApiError(response)
  if (response.status === 204 || response.status === 202) return undefined as T
  return (await response.json()) as T
}

/** A file from the API (for example a resume the student uploaded), with the name it was sent as. */
export async function apiDownload(path: string): Promise<{ blob: Blob; filename: string | null }> {
  const options: RequestOptions = { accept: '*/*' }
  const response = await withRefresh(() => send(path, options), options)
  if (!response.ok) throw await toApiError(response)
  const disposition = response.headers.get('Content-Disposition') ?? ''
  const match = /filename\*=UTF-8''([^;]+)/i.exec(disposition)
  return { blob: await response.blob(), filename: match?.[1] ? decodeURIComponent(match[1]) : null }
}

export interface UploadOptions {
  /** Fraction of the file sent so far, 0 to 1. */
  onProgress?: (fraction: number) => void
  /** The whole file has reached the server; it is now being read. */
  onSent?: () => void
  signal?: AbortSignal
}

/**
 * Sends a form with a file. fetch cannot report upload progress, so this uses XMLHttpRequest, which
 * lets the page show "uploading" and "reading" as the two real stages they are.
 */
export async function apiUpload<T>(
  path: string,
  form: FormData,
  options: UploadOptions = {},
): Promise<T> {
  const post = () =>
    new Promise<Response>((resolve, reject) => {
      const xhr = new XMLHttpRequest()
      xhr.open('POST', `${PREFIX}${path}`)
      xhr.withCredentials = true
      xhr.setRequestHeader('Accept', 'application/json')
      if (accessToken) xhr.setRequestHeader('Authorization', `Bearer ${accessToken}`)
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) options.onProgress?.(event.loaded / event.total)
      }
      xhr.upload.onload = () => options.onSent?.()
      xhr.onload = () => {
        const headers = new Headers()
        const retryAfter = xhr.getResponseHeader('Retry-After')
        if (retryAfter) headers.set('Retry-After', retryAfter)
        resolve(new Response(xhr.responseText, { status: xhr.status, headers }))
      }
      xhr.onerror = () =>
        reject(
          new ApiError({ status: 0, message: 'Cannot reach the server. Check your connection.' }),
        )
      xhr.onabort = () => reject(new DOMException('Aborted', 'AbortError'))
      options.signal?.addEventListener('abort', () => xhr.abort(), { once: true })
      xhr.send(form)
    })
  const response = await withRefresh(post, {})
  if (!response.ok) throw await toApiError(response)
  return (await response.json()) as T
}
