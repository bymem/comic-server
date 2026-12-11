import * as SecureStore from 'expo-secure-store'
import { Platform } from 'react-native'

/**
 * The apps have no localStorage / sessionStorage, which the stores use to keep things on the device (the
 * theme, the install id, the server address, the login). This gives them both, so the same code runs
 * everywhere: localStorage is kept in the keychain (kept across launches), sessionStorage in memory (gone
 * when the app quits, like a closed tab). Imported first, before anything reads them.
 */
if (Platform.OS !== 'web' && typeof globalThis.localStorage === 'undefined') {
	// Reads come from memory after the first; the keychain is the copy that outlives the app
	const cache = new Map<string, string | null>()
	const kept = {
		getItem: (key: string): string | null => {
			if (!cache.has(key)) {
				cache.set(key, SecureStore.getItem(key))
			}
			return cache.get(key) ?? null
		},
		setItem: (key: string, value: string) => {
			cache.set(key, value)
			SecureStore.setItem(key, value)
		},
		removeItem: (key: string) => {
			cache.set(key, null)
			SecureStore.deleteItemAsync(key).catch(() => undefined)
		},
	}

	const memory = new Map<string, string>()
	const session = {
		getItem: (key: string) => memory.get(key) ?? null,
		setItem: (key: string, value: string) => void memory.set(key, value),
		removeItem: (key: string) => void memory.delete(key),
	}

	// Only the three calls the app uses; enough for the stores
	Object.assign(globalThis, { localStorage: kept, sessionStorage: session })
}
