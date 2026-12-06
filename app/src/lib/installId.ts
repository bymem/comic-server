/**
 * This browser's install id (spec 5.3): a random id kept across logins and shared by everyone who logs
 * in here, so the server knows who to list on "Who's reading?". Web: localStorage.
 * (The native app will keep it in SecureStore.)
 */
export function installId(): string {
	const key = 'comicserver.installId'
	let id = localStorage.getItem(key)
	if (!id) {
		// getRandomValues, not randomUUID: the latter only exists on https, and home servers often run on plain http
		id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('')
		localStorage.setItem(key, id)
	}
	return id
}

const unlockedKey = 'comicserver.unlocked'

/**
 * "Who's reading?" shows on launch. On the web a launch is a new tab: once someone is in, reloading the
 * tab doesn't ask again (sessionStorage lasts as long as the tab).
 */
export function isUnlocked(): boolean {
	return sessionStorage.getItem(unlockedKey) === '1'
}

export function setUnlocked(unlocked: boolean) {
	if (unlocked) {
		sessionStorage.setItem(unlockedKey, '1')
	} else {
		sessionStorage.removeItem(unlockedKey)
	}
}

const pinDeclinedKey = (userId: string) => `comicserver.pinDeclined.${userId}`

/** The user said "Not now" to a PIN on this browser, so the login doesn't offer it again here. */
export function pinDeclined(userId: string): boolean {
	return localStorage.getItem(pinDeclinedKey(userId)) === '1'
}

export function declinePin(userId: string) {
	localStorage.setItem(pinDeclinedKey(userId), '1')
}
