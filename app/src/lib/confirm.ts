import { Alert, Platform } from 'react-native'

/** Asks before something destructive. Web: the browser's dialog; app: a native alert. */
export function confirm(title: string, message: string, confirmLabel: string): Promise<boolean> {
	if (Platform.OS === 'web') {
		return Promise.resolve(window.confirm(`${title}\n\n${message}`))
	}

	return new Promise((resolve) =>
		Alert.alert(title, message, [
			{ text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
			{ text: confirmLabel, style: 'destructive', onPress: () => resolve(true) },
		]),
	)
}
