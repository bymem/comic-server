import '~/lib/nativeStorage'

import { Platform } from 'react-native'
import { create } from 'zustand'

/**
 * Which server the app talks to. The website asks the server it came from (same origin, login in cookies);
 * the iPhone and TV apps ask the server whose address was given on the login card, with the login as
 * tokens kept on the device and sent along with every request.
 */
export const native = Platform.OS !== 'web'

const serverKey = 'comicserver.server'
const accessKey = 'comicserver.accessToken'
const refreshKey = 'comicserver.refreshToken'

type ServerState = {
	/** Apps: the server's address, e.g. http://192.168.1.10:8080 (none yet: the login card asks for it). */
	url?: string
	setUrl: (url?: string) => void
}

export const useServer = create<ServerState>((set) => ({
	url: native ? (localStorage.getItem(serverKey) ?? undefined) : undefined,
	setUrl: (url) => {
		if (url) {
			localStorage.setItem(serverKey, url)
		} else {
			localStorage.removeItem(serverKey)
		}
		set({ url })
	},
}))

/** A server path as the app fetches it: the website keeps it as it is, the apps put the server's address in front. */
export function apiUrl(path: string): string {
	return native && path.startsWith('/') ? `${useServer.getState().url ?? ''}${path}` : path
}

/** What someone typed as the server's address, made usable: no spaces or trailing slash, http:// if no scheme. */
export function normalizeServerUrl(input: string): string {
	const trimmed = input.trim().replace(/\/+$/, '')
	return /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`
}

/** True when a Comic Server answers at this address (its health check). */
export async function isComicServer(url: string): Promise<boolean> {
	try {
		const res = await fetch(`${url}/api/v1/health`)
		const body = await res.json()
		return res.ok && body?.status === 'ok'
	} catch {
		return false
	}
}

/** Apps: the login, kept on the device (the keychain). The website's login is in cookies instead. */
export const tokens = {
	access: () => (native ? localStorage.getItem(accessKey) : null),
	refresh: () => (native ? localStorage.getItem(refreshKey) : null),
	/** Keeps the tokens from a login or refresh response. */
	save: (response: { accessToken?: string | null; refreshToken?: string | null }) => {
		if (native && response.accessToken && response.refreshToken) {
			localStorage.setItem(accessKey, response.accessToken)
			localStorage.setItem(refreshKey, response.refreshToken)
		}
	},
	clear: () => {
		if (native) {
			localStorage.removeItem(accessKey)
			localStorage.removeItem(refreshKey)
		}
	},
}

/** Apps: the header that sends the login along (images too); the website sends cookies by itself. */
export function authHeaders(): Record<string, string> | undefined {
	const access = tokens.access()
	return access ? { Authorization: `Bearer ${access}` } : undefined
}

/** An image from the server, e.g. a cover: on the address, with the login for the apps. */
export function imageSource(url: string) {
	return { uri: apiUrl(url), headers: authHeaders() }
}
