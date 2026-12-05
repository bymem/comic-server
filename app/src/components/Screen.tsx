import { type Href, router, useNavigation } from 'expo-router'
import { ChevronLeft } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { Pressable, RefreshControl, ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { Icon, Text } from '~/components/ui'
import { cn } from '~/lib/utils'

type Props = {
	title: string
	/** Shows a back button: back within this tab, or to this parent page when there's nothing to go back to (opened by link or reloaded). */
	backTo?: Href
	backLabel?: string
	/** Shown next to the title, e.g. an "Add" button. */
	actions?: ReactNode
	children?: ReactNode
}

/** Back link + large title + actions; the top of every page (also used as a list header). */
export function ScreenHeader({ title, backTo, backLabel = 'Back', actions }: Omit<Props, 'children'>) {
	const navigation = useNavigation()

	// Only this tab's stack counts: router.canGoBack() is also true when another tab was open before,
	// and would jump to that tab
	const goBack = () => {
		if ((navigation.getState()?.index ?? 0) > 0) {
			navigation.goBack()
		} else if (backTo) {
			router.replace(backTo)
		}
	}

	return (
		<View className="gap-4">
			{backTo && (
				<Pressable onPress={goBack} className="-ml-1 min-h-11 flex-row items-center self-start" role="link">
					<Icon as={ChevronLeft} size={22} className="text-foreground-brand" />
					<Text className="text-foreground-brand">{backLabel}</Text>
				</Pressable>
			)}
			{(!!title || actions) && (
				<View className="flex-row items-center justify-between gap-4">
					<Text size="2xl" className="shrink font-bold">
						{title}
					</Text>
					{actions}
				</View>
			)}
		</View>
	)
}

/** A page: header and scrolling content, clear of the notch/status bar. */
type ScreenProps = Props & {
	onRefresh?: () => void
	refreshing?: boolean
	/** Use the full width (cover rows); otherwise a readable column for forms and lists. */
	wide?: boolean
}

export function Screen({ children, onRefresh, refreshing = false, wide, ...header }: ScreenProps) {
	const insets = useSafeAreaInsets()
	return (
		<ScrollView
			className="flex-1 bg-background"
			contentContainerStyle={{ paddingTop: insets.top }}
			keyboardShouldPersistTaps="handled"
			refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} /> : undefined}
		>
			<View className={cn('w-full gap-4 p-4 tablet:p-6', !wide && 'max-w-3xl')}>
				<ScreenHeader {...header} />
				{children}
			</View>
		</ScrollView>
	)
}

/** Placeholder for a section that comes in a later step. */
export function ComingSoon({ what }: { what: string }) {
	return <Text className="text-foreground-muted">{what} — coming in the next step.</Text>
}
