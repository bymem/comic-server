import { Platform } from 'react-native'

import { DevicePlatform } from '~/api/generated'

/** What this device is, sent with a login: the website, the iPhone / iPad app, the Android app or the TV app. */
export function devicePlatform(): DevicePlatform {
	if (Platform.isTV) {
		return DevicePlatform.Tv
	}
	return Platform.OS === 'ios' ? DevicePlatform.Ios : Platform.OS === 'android' ? DevicePlatform.Android : DevicePlatform.Web
}

/** A readable name for this device, shown in Settings → Devices, e.g. "Safari on iPhone" or "Apple TV". */
export function deviceName(): string {
	if (Platform.OS !== 'web') {
		if (Platform.isTV) {
			return Platform.OS === 'ios' ? 'Apple TV' : 'Android TV'
		}
		return Platform.OS === 'ios' ? (Platform.isPad ? 'iPad app' : 'iPhone app') : 'Android app'
	}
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
