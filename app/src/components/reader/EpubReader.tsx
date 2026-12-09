import { View } from 'react-native'

import type { BookDetailDto, ReaderSettingsDto } from '~/api/generated'
import { Button, Text } from '~/components/ui'

type Props = {
	book: BookDetailDto
	startLocator?: string
	settings: ReaderSettingsDto
	defaults?: ReaderSettingsDto
	onSettingsChange: (patch: Partial<ReaderSettingsDto>) => void
	onClose: () => void
}

/**
 * Native app: the e-book reader runs Readium inside a web view, which comes with the native build (Part 7).
 * The web version is EpubReader.web.tsx.
 */
export function EpubReader({ onClose }: Props) {
	return (
		<View className="flex-1 items-center justify-center gap-4 bg-black p-6">
			<Text className="text-center text-white">E-books can be read in the browser for now. The app's e-book reader comes with the native app.</Text>
			<Button variant="outline" onPress={onClose}>
				<Text>Close</Text>
			</Button>
		</View>
	)
}
