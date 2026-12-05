import type { ReactNode } from 'react'
import { Modal, Pressable, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { Button, Text } from '~/components/ui'

type Props = {
	title: string
	onClose: () => void
	/** Text of the button top right. */
	doneLabel?: string
	children: ReactNode
}

/** A sheet from the bottom on the phone, a centred dialog on wider screens. Tapping outside closes it. */
export function Sheet({ title, onClose, doneLabel = 'Done', children }: Props) {
	const insets = useSafeAreaInsets()
	return (
		<Modal transparent animationType="fade" onRequestClose={onClose}>
			<Pressable className="flex-1 justify-end bg-black/40 tablet:items-center tablet:justify-center" onPress={onClose} aria-label="Close">
				<Pressable
					// Taps inside the sheet don't close it
					onPress={() => {}}
					className="squircle max-h-[85%] w-full gap-4 rounded-t-2xl bg-background p-4 tablet:max-w-md tablet:rounded-2xl"
					style={{ paddingBottom: Math.max(insets.bottom, 16) }}
					role="dialog"
					aria-label={title}
				>
					<View className="flex-row items-center justify-between gap-3">
						<Text size="lg" className="shrink font-semibold" numberOfLines={1}>
							{title}
						</Text>
						<Button variant="ghost" size="sm" onPress={onClose}>
							<Text className="text-foreground-brand">{doneLabel}</Text>
						</Button>
					</View>
					{children}
				</Pressable>
			</Pressable>
		</Modal>
	)
}
