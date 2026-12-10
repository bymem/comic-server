import type { Href } from 'expo-router'
import { type ReactNode, useContext, useEffect } from 'react'
import { RefreshControl, ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { Backdrop, BackButton, CompactBar, Glow, PageCover, PageHeaderContext, usePageChrome } from '~/components/PageChrome'
import { Text } from '~/components/ui'
import { useDesktopLayout } from '~/lib/useDesktopLayout'
import { cn } from '~/lib/utils'

type Props = {
	title: string
	/** Shows a back button: back within this tab, or to this parent page when there's nothing to go back to (opened by link or reloaded). */
	backTo?: Href
	backLabel?: string
	/** The page's buttons: beside the back button when there is one, else next to the title (a tab's first page). */
	actions?: ReactNode
	/** A grey line under the title, e.g. "56 series · 1,234 books". */
	subtitle?: string
	/** The compact bar's title when the page shows its own (title=""), e.g. a series name. */
	compactTitle?: string
	children?: ReactNode
}

/** Round back button + large title + actions; the top of every page (also used as a list header). */
export function ScreenHeader({ title, backTo, backLabel = 'Back', actions, compactTitle, subtitle }: Omit<Props, 'children'>) {
	// Tell the page frame what its compact bar should show once scrolled
	const setHeader = useContext(PageHeaderContext)
	const barTitle = title || compactTitle || ''
	const desktop = useDesktopLayout()
	useEffect(() => {
		// Every render, so the bar's copy of the actions stays current (only the bar re-renders)
		setHeader?.({ title: barTitle, backTo, backLabel, actions })
	})

	// Desktop (Stump-like): one slim row: back button, title and subtitle, the actions on the right
	if (desktop) {
		return (
			<View className="min-h-9 flex-row items-center gap-3">
				{backTo && <BackButton backTo={backTo} label={backLabel} size={40} />}
				{!!title && (
					<View className="flex-1 shrink">
						<Text className="text-3xl font-extrabold desktop:text-xl">{title}</Text>
						{!!subtitle && <Text className="text-foreground-muted">{subtitle}</Text>}
					</View>
				)}
				<View className={cn('flex-row justify-end', !title && 'flex-1')}>{actions}</View>
			</View>
		)
	}

	return (
		<View className="gap-4">
			{/* Sub-pages: the actions share the back button's row, the title sits below; so do pages showing their own title */}
			{(backTo || (!title && actions)) && (
				<View className="flex-row items-center gap-4">
					{backTo && <BackButton backTo={backTo} label={backLabel} />}
					{/* Actions sit on the right; they can fill the row themselves (flex-1) */}
					<View className="flex-1 flex-row justify-end">{actions}</View>
				</View>
			)}
			{!!title && (
				// A tab's first page (no back button) on touch layouts: room above the title, like iOS large titles
				<View className={cn('flex-row items-center justify-between gap-4', !backTo && !desktop && 'pt-12')}>
					<View className="shrink gap-1">
						<Text className="text-3xl font-extrabold tablet:text-4xl desktop:text-xl">{title}</Text>
						{!!subtitle && <Text className="text-foreground-muted">{subtitle}</Text>}
					</View>
					{!backTo && actions}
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
	/** A cover behind the whole page (a book), fixed while it scrolls; instead of the backdrop or glow. */
	cover?: string | null
	/** Tone the cover's top down too (the page shows the cover itself on top). */
	dimCover?: boolean
}

export function Screen({ children, onRefresh, refreshing = false, wide, backdrop, cover, dimCover, ...header }: ScreenProps) {
	const insets = useSafeAreaInsets()
	const desktop = useDesktopLayout()
	const chrome = usePageChrome()

	return (
		<PageHeaderContext.Provider value={chrome.setHeader}>
			<View className="flex-1 bg-background">
				{cover && <PageCover url={cover} scrollY={chrome.scrollY} dim={dimCover} />}
				<ScrollView
					className="flex-1"
					// Phones: room below the content for the floating tab bar
					contentContainerStyle={{ paddingTop: insets.top, paddingBottom: desktop ? 0 : insets.bottom + 88 }}
					keyboardShouldPersistTaps="handled"
					onScroll={chrome.onScroll}
					scrollEventThrottle={32}
					refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} /> : undefined}
				>
					{cover ? null : backdrop ? <Backdrop url={backdrop} /> : <Glow />}
					<View className={cn('w-full gap-6 p-5 tablet:p-6 desktop:gap-5 desktop:p-5', !wide && 'max-w-3xl')}>
						<ScreenHeader {...header} />
						{children}
					</View>
				</ScrollView>
				<CompactBar store={chrome.store} visible={chrome.compact} />
			</View>
		</PageHeaderContext.Provider>
	)
}

/** Placeholder for a section that comes in a later step. */
export function ComingSoon({ what }: { what: string }) {
	return <Text className="text-foreground-muted">{what} — coming in the next step.</Text>
}
