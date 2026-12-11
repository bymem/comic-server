import { apiUrl, authHeaders, native, tokens } from '~/lib/server'

/**
 * What happens when the server ends the session (a 401 a refresh couldn't fix). The login store sets it, so this
 * file doesn't import the store (the store imports the API, which imports this file).
 */
let onSessionLost = () => {}
export function setSessionLostHandler(handler: () => void) {
	onSessionLost = handler
}

/** The body of an API error (ASP.NET ProblemDetails). */
type Problem = {
	title?: string
	detail?: string
	/** Validation errors per field. */
	errors?: Record<string, string[]>
}

/** A failed API call, with the server's message when it sent one. */
export class ApiError extends Error {
	constructor(
		public status: number,
		public problem?: Problem,
	) {
		const firstValidationError = problem?.errors ? Object.values(problem.errors)[0]?.[0] : undefined
		super(firstValidationError ?? problem?.detail ?? problem?.title ?? `Request failed (${status})`)
	}
}

/** Turns any thrown error into a message for the user. */
export function errorMessage(error: unknown): string {
	// The login rate limit sends no message of its own
	if (error instanceof ApiError && error.status === 429) {
		return 'Too many tries. Wait a minute and try again.'
	}
	if (error instanceof ApiError) {
		return error.message
	}
	return 'Could not reach the server.'
}

// One refresh at a time: requests that fail together all wait for the same refresh
let refreshing: Promise<boolean> | null = null

function refreshSession(): Promise<boolean> {
	refreshing ??= (native ? refreshTokens() : fetch('/api/v1/auth/refresh', { method: 'POST' }).then((res) => res.ok))
		.catch(() => false)
		.finally(() => {
			refreshing = null
		})
	return refreshing
}

/** Apps: a new token pair for the kept refresh token (the website's refresh token is a cookie). */
async function refreshTokens(): Promise<boolean> {
	const refreshToken = tokens.refresh()
	if (!refreshToken) {
		return false
	}
	const res = await fetch(apiUrl('/api/v1/auth/refresh'), {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ refreshToken }),
	})
	if (!res.ok) {
		return false
	}
	tokens.save(await res.json())
	return true
}

/** A request as it goes out: apps put the server's address in front and send the login token along. */
function send(url: RequestInfo | URL, init?: RequestInit): Promise<Response> {
	// The website, and full addresses (the e-book reader's): as they are
	if (!native || typeof url !== 'string') {
		return fetch(url, init)
	}
	const headers = new Headers(init?.headers)
	for (const [name, value] of Object.entries(authHeaders() ?? {})) {
		headers.set(name, value)
	}
	return fetch(apiUrl(url), { ...init, headers })
}

/**
 * A plain fetch that renews an expired login once (web cookies), for code that needs the raw Response —
 * the e-book reader's manifest, positions and chapters.
 */
export const authFetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
	const res = await send(input, init)
	if (res.status === 401 && (await refreshSession())) {
		return send(input, init)
	}
	return res
}

/**
 * The fetch every generated API call goes through (see orval.config.ts).
 * Web: the login lives in httpOnly cookies on the same origin, so requests need no token. Apps: the server's
 * address in front and the access token as a header (see `send`). When the 15-minute access token has
 * expired, the refresh token gets a new one and the request is retried once.
 */
export const apiFetch = async <T>(url: string, options: RequestInit): Promise<T> => {
	let res = await send(url, options)

	if (res.status === 401 && !url.startsWith('/api/v1/auth/')) {
		if (await refreshSession()) {
			res = await send(url, options)
		}
		if (res.status === 401) {
			onSessionLost()
		}
	}

	if (!res.ok) {
		const problem = await res.json().catch(() => undefined)
		throw new ApiError(res.status, problem)
	}

	const text = await res.text()
	const body = text ? JSON.parse(text) : undefined
	// Apps: a login (password, PIN, first-run setup) sends the tokens in its answer; keep them
	if (native && url.startsWith('/api/v1/auth/') && body?.refreshToken) {
		tokens.save(body)
	}
	return body as T
}
