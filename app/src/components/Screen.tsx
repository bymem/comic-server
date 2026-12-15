import { type Href, useIsFocused } from 'expo-router'
import { type ReactNode, useContext, useEffect, useState } from 'react'
import { Platform, RefreshControl, ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { Backdrop, BackButton, CompactBar, desktopBarHeight, Glow, tvBarHeight, PageCover, PageHeaderContext, usePageChrome } from '~/components/PageChrome'
import { Text } from '~/components/ui'
import { useDesktopLayout } from '~/lib/useDesktopLayout'
import { cn } from '~/lib/utils'
import { useSidebarInset } from '~/stores/sidebar'
import { useTvBar } from '~/stores/tvBar'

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
		setHeader?.({ title: barTitle, subtitle, backTo, backLabel, actions })
	})

	useTvActions(actions)

	// Desktop (Stump-like): the title, back link and buttons are in the page's top bar (PageChrome)
	if (desktop) {
		return null
	}

	// TV: no back button (the remote's Menu goes back) and the buttons are in the top bar: just the title, small
	if (Platform.isTV) {
		return title ? (
			<View className="gap-1">
				<Text className="text-2xl font-extrabold">{title}</Text>
				{!!subtitle && <Text className="text-foreground-muted">{subtitle}</Text>}
			</View>
		) : null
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

/** TV: while its page is on screen, its buttons (filter, options) show on the right of the top bar. */
function useTvActions(actions: ReactNode) {
	const [owner] = useState(() => ({}))
	const focused = useIsFocused()
	const setActions = useTvBar((state) => state.setActions)
	const clear = useTvBar((state) => state.clear)
	// Every render while on screen, so the bar's copy of the buttons stays current (only the bar re-renders)
	useEffect(() => {
		if (Platform.isTV && focused) {
			setActions(owner, actions)
		}
	})
	useEffect(() => {
		if (Platform.isTV && !focused) {
			clear(owner)
		}
	}, [focused, owner, clear])
	useEffect(() => () => clear(owner), [owner, clear])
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
	const inset = useSidebarInset()
	const chrome = usePageChrome()

	return (
		<PageHeaderContext.Provider value={chrome.setHeader}>
			<View className="flex-1 bg-background">
				{cover && <PageCover url={cover} scrollY={chrome.scrollY} dim={dimCover} />}
				<ScrollView
					ref={chrome.scrollRef as never}
					className="flex-1"
					// Phones: room below the content for the floating tab bar
					// Desktop: below the top bar and clear of the floating sidebar (the background runs under both)
					contentContainerStyle={desktop ? { paddingTop: desktopBarHeight, paddingLeft: inset } : { paddingTop: Platform.isTV ? tvBarHeight : insets.top, paddingBottom: insets.bottom + 88, paddingLeft: inset }}
					keyboardShouldPersistTaps="handled"
					onScroll={chrome.onScroll}
					scrollEventThrottle={32}
					refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} /> : undefined}
				>
					{cover ? null : backdrop ? <Backdrop url={backdrop} /> : <Glow />}
					<View className={cn('w-full gap-6 p-5 tablet:p-6 desktop:gap-5 desktop:p-5', !wide && 'max-w-3xl desktop:max-w-2xl')}>
						<ScreenHeader {...header} />
						{children}
					</View>
				</ScrollView>
				<CompactBar store={chrome.store} visible={chrome.compact} scrollY={chrome.scrollY} />
			</View>
		</PageHeaderContext.Provider>
	)
}

/** Placeholder for a section that comes in a later step. */
export function ComingSoon({ what }: { what: string }) {
	return <Text className="text-foreground-muted">{what} — coming in the next step.</Text>
}
