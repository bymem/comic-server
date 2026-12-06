import { Platform } from 'react-native'

/**
 * Lets the user choose a picture file. Web: the browser's file dialog (photos on phones).
 * The native build will use the photo library here; until then it returns null there.
 */
export function pickImage(): Promise<File | null> {
	if (Platform.OS !== 'web') {
		return Promise.resolve(null)
	}
	return new Promise((resolve) => {
		const input = document.createElement('input')
		input.type = 'file'
		input.accept = 'image/*'
		input.onchange = () => resolve(input.files?.[0] ?? null)
		input.oncancel = () => resolve(null)
		input.click()
	})
}
