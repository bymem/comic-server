import { type Href, useIsFocused } from 'expo-router'
import { type ReactNode, useEffect, useState } from 'react'
import { RefreshControl, ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { Backdrop, Glow, tvBarHeight, PageCover, usePageChrome } from '~/components/PageChrome'
import { Text } from '~/components/ui'
import { cn } from '~/lib/utils'
import { useTvBar } from '~/stores/tvBar'

type Props = {
	title: string
	/** Kept so pages pass the same props as elsewhere: the remote's Menu goes back, so there is no back button. */
	backTo?: Href
	backLabel?: string
	/** The page's buttons: on the right of the top bar while the page is on screen. */
	actions?: ReactNode
	/** A grey line under the title, e.g. "56 series · 1,234 books". */
	subtitle?: string
	compactTitle?: string
	children?: ReactNode
}

/**
 * TV (Screen.tsx elsewhere): the top of a page is just its title, small. No back button (Menu goes back), and the
 * page's buttons sit in the fixed top bar; nothing follows the page as it scrolls (the title scrolls away).
 */
export function ScreenHeader({ title, actions, subtitle }: Omit<Props, 'children'>) {
	useTvActions(actions)

	return title ? (
		<View className="gap-1">
			<Text className="text-2xl font-extrabold">{title}</Text>
			{!!subtitle && <Text className="text-foreground-muted">{subtitle}</Text>}
		</View>
	) : null
}

/** While its page is on screen, its buttons (filter, options) show on the right of the top bar. */
function useTvActions(actions: ReactNode) {
	const [owner] = useState(() => ({}))
	const focused = useIsFocused()
	const setActions = useTvBar((state) => state.setActions)
	const clear = useTvBar((state) => state.clear)
	// Every render while on screen, so the bar's copy of the buttons stays current (only the bar re-renders)
	useEffect(() => {
		if (focused) {
			setActions(owner, actions)
		}
	})
	useEffect(() => {
		if (!focused) {
			clear(owner)
		}
	}, [focused, owner, clear])
	useEffect(() => () => clear(owner), [owner, clear])
}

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

/** A page: header and scrolling content, below the fixed top bar. */
export function Screen({ children, onRefresh, refreshing = false, wide, backdrop, cover, dimCover, ...header }: ScreenProps) {
	const insets = useSafeAreaInsets()
	const chrome = usePageChrome()

	return (
		<View className="flex-1 bg-background">
			{cover && <PageCover url={cover} scrollY={chrome.scrollY} dim={dimCover} />}
			<ScrollView
				ref={chrome.scrollRef as never}
				className="flex-1"
				contentContainerStyle={{ paddingTop: tvBarHeight, paddingBottom: insets.bottom + 88 }}
				onScroll={chrome.onScroll}
				scrollEventThrottle={32}
				refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} /> : undefined}
			>
				{cover ? null : backdrop ? <Backdrop url={backdrop} /> : <Glow />}
				<View className={cn('w-full gap-6 p-5 tablet:p-6', !wide && 'max-w-3xl')}>
					<ScreenHeader {...header} />
					{children}
				</View>
			</ScrollView>
		</View>
	)
}

/** Placeholder for a section that comes in a later step. */
export function ComingSoon({ what }: { what: string }) {
	return <Text className="text-foreground-muted">{what} — coming in the next step.</Text>
}
