import { type Href, router, usePathname } from 'expo-router'
import { TabList, Tabs, TabSlot, TabTrigger, type TabTriggerSlotProps } from 'expo-router/ui'
import { BookCopy, ChevronDown, Heart, House, Layers, Library, LibraryBig, ListOrdered, type LucideIcon, Search, Settings } from 'lucide-react-native'
import { type ComponentRef, createContext, forwardRef, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { Pressable, View } from 'react-native'

import { useLibrariesList } from '~/api/generated'
import { Frosted } from '~/components/Frosted'
import { FrostedCircle } from '~/components/FrostedCircle'
import { AccountMenu } from '~/components/home/AccountMenu'
import { MenuButton, MenuDivider, MenuItem } from '~/components/MenuButton'
import { tvBarHeight } from '~/components/PageChrome'
import { SearchOverlay } from '~/components/search/SearchOverlay'
import { TVFocusArea } from '~/components/TVFocusArea'
import { Icon, Text } from '~/components/ui'
import { Pressable as SharedPressable, TVFocusedContext, useFocusTint } from '~/components/ui/pressable'
import { remSize, tv } from '~/lib/tvScale'
import { cn } from '~/lib/utils'
import { useTvBar } from '~/stores/tvBar'

/** The pill's height before the TV's scale: the phone's tab bar (its 48px buttons and their margin). */
const pillBase = 60

/** Whether the remote is on one of the pill's tabs, and the tabs telling it they took or lost the remote. */
const PillFocus = createContext<{ any: boolean; report: (focused: boolean) => void }>({ any: false, report: () => {} })

/**
 * Tracks the remote on the pill's tabs. Moving from tab to tab sends one tab's blur and the next one's focus apart,
 * so "none" waits a moment: the current tab doesn't flash open in between.
 */
function usePillFocus() {
	const count = useRef(0)
	const [any, setAny] = useState(false)
	const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
	const report = useCallback((focused: boolean) => {
		count.current += focused ? 1 : -1
		clearTimeout(timer.current)
		if (count.current > 0) {
			setAny(true)
		} else {
			timer.current = setTimeout(() => setAny(false), 80)
		}
	}, [])
	useEffect(() => () => clearTimeout(timer.current), [])
	return { any, report }
}

/**
 * TV: the navigation fixed along the top. The account avatar on the left; the phone's frosted pill (Home,
 * Library as a dropdown, Lists, Settings) and the round Search button centred together; the page's own
 * buttons (filter, options) on the right. Pages scroll under it and start below it (tvBarHeight).
 */
export function TvTabs({ onSearch }: { onSearch: () => void }) {
	const actions = useTvBar((state) => state.actions)
	// The glass runs from the first tab's left edge to the last one's right edge (the tabs can't sit in a wrapper of their own)
	const [pillLeft, setPillLeft] = useState(0)
	const [pillRight, setPillRight] = useState(0)
	// The tabs' margin (m-1.5) and the pill's height
	const tabMargin = 0.375 * remSize
	const pillHeight = tv(pillBase)
	const pillFocus = usePillFocus()
	return (
		<PillFocus.Provider value={pillFocus}>
			<Tabs style={{ flex: 1 }}>
				<TabSlot style={{ flex: 1 }} />
				<TabList asChild>
					{/* Triggers must be direct children of this view, or expo-router doesn't find the routes. In line with the pages' content.
					    One focus area across the screen: Up from any cover reaches the bar (on the item last used) */}
					<TVFocusArea
						pointerEvents="box-none"
						style={{ position: 'absolute', left: 1.5 * remSize, right: 1.5 * remSize, top: (tvBarHeight - pillHeight) / 2, height: pillHeight, flexDirection: 'row', justifyContent: 'center', alignItems: 'center' }}
					>
						<View style={{ position: 'absolute', left: 0 }}>
							<AccountMenu />
						</View>
						{/* The pill's glass, behind its tabs (the next children up to Settings) */}
						<View style={{ position: 'absolute', left: pillLeft, top: 0, width: pillRight - pillLeft, height: pillHeight }}>
							<Frosted raised className="absolute inset-0 rounded-full border border-edge" />
						</View>
						<TabTrigger name="(home)" href="/" asChild>
							<TvTabButton label="Home" icon={House} rootHref="/" onLayout={(event) => setPillLeft(event.nativeEvent.layout.x - tabMargin)} />
						</TabTrigger>
						{/* Library is a dropdown instead; its trigger stays mounted (expo-router needs it) but isn't shown */}
						<TabTrigger name="library" href="/library" asChild>
							<Pressable style={{ display: 'none' }} focusable={false} />
						</TabTrigger>
						<TvLibraryMenu />
						<TabTrigger name="lists" href="/lists" asChild>
							<TvTabButton label="Lists" icon={ListOrdered} rootHref="/lists" />
						</TabTrigger>
						<TabTrigger name="settings" href="/settings" asChild>
							<TvTabButton
								label="Settings"
								icon={Settings}
								rootHref="/settings"
								onLayout={(event) => setPillRight(event.nativeEvent.layout.x + event.nativeEvent.layout.width + tabMargin)}
							/>
						</TabTrigger>
						<SharedPressable onPress={onSearch} aria-label="Search" role="button" className="ml-3 rounded-full">
							<FrostedCircle size={56}>
								<Icon as={Search} size={22} className="text-foreground" />
							</FrostedCircle>
						</SharedPressable>
						{/* The page's buttons, on the right */}
						<View style={{ position: 'absolute', right: 0, flexDirection: 'row', alignItems: 'center' }}>{actions}</View>
					</TVFocusArea>
				</TabList>
				<SearchOverlay />
			</Tabs>
		</PillFocus.Provider>
	)
}

/**
 * TV: a tab in the pill, as on the phone: a grey icon, or a darker pill with its label for the current section
 * and for the tab the remote is on (it expands to show where you are). Only one label at a time: while the remote
 * is on another tab, the current section shrinks to its icon (still dark).
 */
function TvPillContent({ label, icon, active, chevron }: { label: string; icon: LucideIcon; active?: boolean; chevron?: boolean }) {
	const focused = useContext(TVFocusedContext)
	const pill = useContext(PillFocus)
	const { report } = pill
	useEffect(() => {
		if (!focused) {
			return
		}
		report(true)
		return () => report(false)
	}, [focused, report])
	const open = focused || (active && !pill.any)
	// The item the remote is on fills with the theme colour; the current page stays dark
	const tint = useFocusTint()
	return (
		<View style={[{ flexDirection: 'row', justifyContent: 'center' }, focused && { backgroundColor: tint }]} className={cn('h-12 items-center gap-2 rounded-full', open ? 'px-4' : 'w-16', !focused && active && 'bg-black/50')}>
			<Icon as={icon} size={22} className={open ? 'text-foreground' : 'text-foreground-muted'} />
			{open && <Text className="text-sm font-semibold text-foreground">{label}</Text>}
			{open && chevron && <Icon as={ChevronDown} size={16} className="text-foreground" />}
		</View>
	)
}

/** TV: a section's tab in the pill. Pressing the section you're in goes back to its first page. */
const TvTabButton = forwardRef<ComponentRef<typeof Pressable>, TabTriggerSlotProps & { rootHref: Href; label: string; icon: LucideIcon }>(
	({ rootHref, label, icon, isFocused, onPress, ...props }, ref) => (
		<SharedPressable
			ref={ref}
			{...props}
			onPress={(event) => (isFocused ? router.dismissTo(rootHref) : onPress?.(event))}
			aria-label={label}
			tvFocus="self"
			// TabTrigger passes an inline row style of its own
			style={{ flexDirection: 'row' }}
			className="m-1.5 rounded-full"
		>
			<TvPillContent label={label} icon={icon} active={isFocused} />
		</SharedPressable>
	),
)
TvTabButton.displayName = 'TvTabButton'

/** TV: Library in the pill, a dropdown: each library first, then all libraries and the library pages. */
function TvLibraryMenu() {
	const libraries = useLibrariesList()
	const pathname = usePathname()
	const active = pathname === '/library' || pathname.startsWith('/library/')
	return (
		<MenuButton
			label="Library"
			bare
			tvFocus="self"
			className="m-1.5 h-12 rounded-full"
			menu={
				<>
					{libraries.data?.map((library) => (
						<MenuItem key={library.id} icon={Library} label={library.name ?? ''} onPress={() => router.navigate(`/library/${library.id}`)} />
					))}
					<MenuDivider />
					<MenuItem icon={LibraryBig} label="All libraries" onPress={() => router.navigate('/library')} />
					<MenuItem icon={BookCopy} label="Books" onPress={() => router.navigate('/library/books')} />
					<MenuItem icon={Layers} label="Series" onPress={() => router.navigate('/library/series')} />
					<MenuItem icon={Heart} label="Favorites" onPress={() => router.navigate('/library/favorites')} />
					<MenuItem icon={ListOrdered} label="Lists" onPress={() => router.navigate('/library/lists')} />
				</>
			}
		>
			<TvPillContent label="Library" icon={LibraryBig} active={active} chevron />
		</MenuButton>
	)
}
