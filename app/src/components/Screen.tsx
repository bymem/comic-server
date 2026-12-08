import type { Href } from 'expo-router'
import { type ReactNode, useContext, useEffect } from 'react'
import { RefreshControl, ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { Backdrop, BackButton, CompactBar, Glow, PageHeaderContext, usePageChrome } from '~/components/PageChrome'
import { Text } from '~/components/ui'
import { useDesktopLayout } from '~/lib/useDesktopLayout'
import { cn } from '~/lib/utils'

type Props = {
	title: string
	/** Shows a back button: back within this tab, or to this parent page when there's nothing to go back to (opened by link or reloaded). */
	backTo?: Href
	backLabel?: string
	/** Shown next to the title, e.g. an "Add" button. */
	actions?: ReactNode
	/** The compact bar's title when the page shows its own (title=""), e.g. a series name. */
	compactTitle?: string
	children?: ReactNode
}

/** Round back button + large title + actions; the top of every page (also used as a list header). */
export function ScreenHeader({ title, backTo, backLabel = 'Back', actions, compactTitle }: Omit<Props, 'children'>) {
	// Tell the page frame what its compact bar should show once scrolled
	const setHeader = useContext(PageHeaderContext)
	const barTitle = title || compactTitle || ''
	const desktop = useDesktopLayout()
	useEffect(() => {
		setHeader?.({ title: barTitle, backTo, backLabel })
		// backTo is a new string/object each render; the title and label are what change
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [setHeader, barTitle, backLabel])

	return (
		<View className="gap-4">
			{/* Without a title (the page shows its own), the actions share the back button's row */}
			{(backTo || (!title && actions)) && (
				<View className="flex-row items-center gap-4">
					{backTo && <BackButton backTo={backTo} label={backLabel} />}
					{/* Actions sit on the right; they can fill the row themselves (flex-1) */}
					{!title && <View className="flex-1 flex-row justify-end">{actions}</View>}
				</View>
			)}
			{!!title && (
				// A tab's first page (no back button) on touch layouts: room above the title, like iOS large titles
				<View className={cn('flex-row items-center justify-between gap-4', !backTo && !desktop && 'pt-12')}>
					<Text className="shrink text-3xl font-extrabold tablet:text-4xl">{title}</Text>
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
	/** A cover URL: shown blurred behind the top of the page instead of the accent glow. */
	backdrop?: string | null
}

export function Screen({ children, onRefresh, refreshing = false, wide, backdrop, ...header }: ScreenProps) {
	const insets = useSafeAreaInsets()
	const desktop = useDesktopLayout()
	const chrome = usePageChrome()

	return (
		<PageHeaderContext.Provider value={chrome.setHeader}>
			<View className="flex-1 bg-background">
				<ScrollView
					className="flex-1"
					// Phones: room below the content for the floating tab bar
					contentContainerStyle={{ paddingTop: insets.top, paddingBottom: desktop ? 0 : insets.bottom + 88 }}
					keyboardShouldPersistTaps="handled"
					onScroll={chrome.onScroll}
					scrollEventThrottle={32}
					refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} /> : undefined}
				>
					{backdrop ? <Backdrop url={backdrop} /> : <Glow />}
					<View className={cn('w-full gap-6 p-5 tablet:p-6', !wide && 'max-w-3xl')}>
						<ScreenHeader {...header} />
						{children}
					</View>
				</ScrollView>
				<CompactBar header={chrome.header} visible={chrome.compact} />
			</View>
		</PageHeaderContext.Provider>
	)
}

/** Placeholder for a section that comes in a later step. */
export function ComingSoon({ what }: { what: string }) {
	return <Text className="text-foreground-muted">{what} — coming in the next step.</Text>
}
