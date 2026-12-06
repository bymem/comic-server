/** "just now", "5 min ago", "3 h ago", "2 days ago", or the date. */
export function timeAgo(iso: string | null | undefined): string {
	if (!iso) {
		return 'never'
	}

	const seconds = (Date.now() - new Date(iso).getTime()) / 1000
	if (seconds < 60) {
		return 'just now'
	}
	if (seconds < 3600) {
		return `${Math.floor(seconds / 60)} min ago`
	}
	if (seconds < 86400) {
		return `${Math.floor(seconds / 3600)} h ago`
	}
	if (seconds < 7 * 86400) {
		const days = Math.floor(seconds / 86400)
		return days === 1 ? 'yesterday' : `${days} days ago`
	}
	return new Date(iso).toLocaleDateString()
}

/** 1234 -> "1,234" (locale formatting). */
export function count(value: number | undefined, singular: string, plural = `${singular}s`): string {
	const n = value ?? 0
	return `${n.toLocaleString()} ${n === 1 ? singular : plural}`
}

/** Reading time: "0 min", "23 min", "1 h 5 min", "120 h". */
export function readingTime(seconds: number | undefined): string {
	const minutes = Math.floor((seconds ?? 0) / 60)
	if (minutes < 60) {
		return `${minutes} min`
	}
	const hours = Math.floor(minutes / 60)
	return hours >= 10 || minutes % 60 === 0 ? `${hours} h` : `${hours} h ${minutes % 60} min`
}

/** A server date ("2026-12-06", no time) as a local Date. */
export function localDate(value: string): Date {
	const [year, month, day] = value.split('-').map(Number)
	return new Date(year, month - 1, day)
}

/** 1536 -> "1.5 KB", 0 -> "0 B" (1024-based, like file managers). */
export function bytes(value: number | undefined): string {
	let size = value ?? 0
	const units = ['B', 'KB', 'MB', 'GB', 'TB']
	let unit = 0
	while (size >= 1024 && unit < units.length - 1) {
		size /= 1024
		unit++
	}
	return `${unit === 0 ? size : size.toFixed(size < 10 ? 1 : 0)} ${units[unit]}`
}
