const MAX = 10

const key = (userId: string) => `comicserver.recentSearches.${userId}`

/** The user's last searches on this device, newest first. Web: localStorage (per user, as devices are shared). */
export function recentSearches(userId: string): string[] {
	try {
		const value = JSON.parse(localStorage.getItem(key(userId)) ?? '[]')
		return Array.isArray(value) ? value.filter((item) => typeof item === 'string') : []
	} catch {
		return []
	}
}

/** Puts the search first; the same text in other casing is replaced, and only the newest 10 are kept. */
export function rememberSearch(userId: string, text: string): string[] {
	const list = [text, ...recentSearches(userId).filter((item) => item.toLowerCase() !== text.toLowerCase())].slice(0, MAX)
	localStorage.setItem(key(userId), JSON.stringify(list))
	return list
}

export function clearSearches(userId: string) {
	localStorage.removeItem(key(userId))
}
