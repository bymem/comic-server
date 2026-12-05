import { Platform } from 'react-native'

/**
 * The page this device was last on, per book — to tell whether another device moved on (spec 4.6:
 * "Continue from page 42 (read on iPad)?"). The web keeps it in localStorage; the native app keeps it in
 * memory for now (stored for good together with offline reading, Part 7).
 */
const memory = new Map<string, number>()
const key = (bookId: string) => `reader:page:${bookId}`

export function getLocalPage(bookId: string): number | undefined {
	if (Platform.OS === 'web') {
		const value = Number(globalThis.localStorage?.getItem(key(bookId)))
		return value > 0 ? value : undefined
	}
	return memory.get(bookId)
}

/** An e-book position on this device: Readium position, percentage, and the exact locator (JSON). */
export type LocalEpubPosition = { position: number; percentage: number; locator: string }

const memoryEpub = new Map<string, LocalEpubPosition>()
const epubKey = (bookId: string) => `reader:epub:${bookId}`

export function getLocalEpubPosition(bookId: string): LocalEpubPosition | undefined {
	if (Platform.OS === 'web') {
		try {
			return JSON.parse(globalThis.localStorage?.getItem(epubKey(bookId)) ?? 'null') ?? undefined
		} catch {
			return undefined
		}
	}
	return memoryEpub.get(bookId)
}

export function setLocalEpubPosition(bookId: string, value: LocalEpubPosition) {
	if (Platform.OS === 'web') {
		globalThis.localStorage?.setItem(epubKey(bookId), JSON.stringify(value))
	} else {
		memoryEpub.set(bookId, value)
	}
}

export function setLocalPage(bookId: string, page: number) {
	if (Platform.OS === 'web') {
		globalThis.localStorage?.setItem(key(bookId), String(page))
	} else {
		memory.set(bookId, page)
	}
}
