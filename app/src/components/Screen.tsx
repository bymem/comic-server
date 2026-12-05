import type { ReactNode } from 'react'
import { ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { Text } from '~/components/ui'

type Props = {
	title: string
	children?: ReactNode
}

/** A tab's page: large title and scrolling content, clear of the notch/status bar. */
export function Screen({ title, children }: Props) {
	const insets = useSafeAreaInsets()
	return (
		<ScrollView className="flex-1 bg-background" contentContainerStyle={{ paddingTop: insets.top }}>
			<View className="gap-4 p-4 tablet:p-6">
				<Text size="2xl" className="font-bold">
					{title}
				</Text>
				{children}
			</View>
		</ScrollView>
	)
}

/** Placeholder for a section that comes in a later step. */
export function ComingSoon({ what }: { what: string }) {
	return <Text className="text-foreground-muted">{what} — coming in the next step.</Text>
}
