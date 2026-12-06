import { useAuthStore } from '~/stores/auth'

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
	refreshing ??= fetch('/api/v1/auth/refresh', { method: 'POST' })
		.then((res) => res.ok)
		.catch(() => false)
		.finally(() => {
			refreshing = null
		})
	return refreshing
}

/**
 * A plain fetch that renews an expired login once (web cookies), for code that needs the raw Response —
 * the e-book reader's manifest, positions and chapters.
 */
export const authFetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
	const res = await fetch(input, init)
	if (res.status === 401 && (await refreshSession())) {
		return fetch(input, init)
	}
	return res
}

/**
 * The fetch every generated API call goes through (see orval.config.ts).
 * Web: the login lives in httpOnly cookies on the same origin, so requests need no token. When the
 * 15-minute access cookie has expired, the refresh cookie gets a new one and the request is retried once.
 * (The native app's server URL + Bearer tokens are added with the native build.)
 */
export const apiFetch = async <T>(url: string, options: RequestInit): Promise<T> => {
	let res = await fetch(url, options)

	if (res.status === 401 && !url.startsWith('/api/v1/auth/')) {
		if (await refreshSession()) {
			res = await fetch(url, options)
		}
		if (res.status === 401) {
			useAuthStore.getState().signedOut()
		}
	}

	if (!res.ok) {
		const problem = await res.json().catch(() => undefined)
		throw new ApiError(res.status, problem)
	}

	const text = await res.text()
	return (text ? JSON.parse(text) : undefined) as T
}
