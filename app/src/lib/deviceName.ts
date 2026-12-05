/** A readable name for this browser, shown in Settings → Devices, e.g. "Safari on iPhone". */
export function webDeviceName(): string {
	const ua = navigator.userAgent

	const browser = /Edg\//.test(ua)
		? 'Edge'
		: /Firefox\//.test(ua)
			? 'Firefox'
			: /Chrome\//.test(ua)
				? 'Chrome'
				: /Safari\//.test(ua)
					? 'Safari'
					: 'Browser'

	// iPadOS Safari reports itself as a Mac; touch support gives it away
	const os = /iPhone/.test(ua)
		? 'iPhone'
		: /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
			? 'iPad'
			: /Macintosh/.test(ua)
				? 'Mac'
				: /Windows/.test(ua)
					? 'Windows'
					: /Android/.test(ua)
						? 'Android'
						: /Linux/.test(ua)
							? 'Linux'
							: ''

	return os ? `${browser} on ${os}` : browser
}
