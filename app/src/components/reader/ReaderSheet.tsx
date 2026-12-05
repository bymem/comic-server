import type { ReactNode } from 'react'
import { Pressable, ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { Text } from '~/components/ui'

/** A panel sliding up over the reader (settings, bookmarks). Tap outside to close. Uses the app theme, not the reader's black. */
export function ReaderSheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
	const insets = useSafeAreaInsets()
	return (
		<View className="absolute inset-0 justify-end">
			<Pressable className="absolute inset-0 bg-black/40" onPress={onClose} aria-label="Close" />
			<View
				className="squircle max-h-[80%] w-full max-w-lg self-center rounded-t-2xl bg-background"
				style={{ paddingBottom: insets.bottom + 16 }}
				role="dialog"
				aria-label={title}
			>
				<View className="items-center pt-2">
					<View className="h-1 w-10 rounded-full bg-edge" />
				</View>
				<Text size="lg" className="px-5 pb-2 pt-3 font-semibold">
					{title}
				</Text>
				<ScrollView contentContainerClassName="gap-5 px-5 pb-2" keyboardShouldPersistTaps="handled">
					{children}
				</ScrollView>
			</View>
		</View>
	)
}
