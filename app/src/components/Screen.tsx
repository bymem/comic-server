import { type Href, router } from 'expo-router'
import { ChevronLeft } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { Pressable, ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { Icon, Text } from '~/components/ui'

type Props = {
	title: string
	/** Shows a back button; goes back, or to this page when there's no history (opened by URL). */
	backTo?: Href
	backLabel?: string
	/** Shown next to the title, e.g. an "Add" button. */
	actions?: ReactNode
	children?: ReactNode
}

/** A page: large title and scrolling content, clear of the notch/status bar. */
export function Screen({ title, backTo, backLabel = 'Back', actions, children }: Props) {
	const insets = useSafeAreaInsets()

	const goBack = () => {
		if (router.canGoBack()) {
			router.back()
		} else if (backTo) {
			router.replace(backTo)
		}
	}

	return (
		<ScrollView
			className="flex-1 bg-background"
			contentContainerStyle={{ paddingTop: insets.top }}
			keyboardShouldPersistTaps="handled"
		>
			<View className="w-full max-w-3xl gap-4 p-4 tablet:p-6">
				{backTo && (
					<Pressable onPress={goBack} className="-ml-1 min-h-11 flex-row items-center self-start" role="link">
						<Icon as={ChevronLeft} size={22} className="text-foreground-brand" />
						<Text className="text-foreground-brand">{backLabel}</Text>
					</Pressable>
				)}
				<View className="flex-row items-center justify-between gap-4">
					<Text size="2xl" className="shrink font-bold">
						{title}
					</Text>
					{actions}
				</View>
				{children}
			</View>
		</ScrollView>
	)
}

/** Placeholder for a section that comes in a later step. */
export function ComingSoon({ what }: { what: string }) {
	return <Text className="text-foreground-muted">{what} — coming in the next step.</Text>
}
