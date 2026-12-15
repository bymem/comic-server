import { type Href, router, usePathname } from 'expo-router'
import { TabList, Tabs, TabSlot, TabTrigger, type TabTriggerSlotProps } from 'expo-router/ui'
import {
	Activity,
	BookCopy,
	BookmarkPlus,
	ChartColumn,
	ChevronDown,
	ChevronLeft,
	ChevronUp,
	Heart,
	House,
	KeyRound,
	Layers,
	Library,
	LibraryBig,
	ListOrdered,
	type LucideIcon,
	Palette,
	ScrollText,
	Search,
	Server,
	Settings,
	Sparkles,
	Tag,
	Trash2,
	UserRound,
	Users,
} from 'lucide-react-native'
import { type ComponentRef, createContext, forwardRef, useContext, useEffect, useState } from 'react'
import { Platform, Pressable, ScrollView, View, useWindowDimensions } from 'react-native'
import Animated, { Easing, type SharedValue, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { TVFocusArea } from '~/components/TVFocusArea'
import { useLibrariesList, useReadingListsList, useSmartListsList } from '~/api/generated'
import { Frosted } from '~/components/Frosted'
import { AccountMenu } from '~/components/home/AccountMenu'
import { FrostedCircle } from '~/components/FrostedCircle'
import { MenuButton, MenuDivider, MenuItem } from '~/components/MenuButton'
import { tvBarHeight } from '~/components/PageChrome'
import { SearchOverlay } from '~/components/search/SearchOverlay'
import { Icon, Text } from '~/components/ui'
import { Pressable as SharedPressable, TVFocusedContext, useFocusTint } from '~/components/ui/pressable'
import { remSize, tv } from '~/lib/tvScale'
import { useDesktopLayout, useSideRail } from '~/lib/useDesktopLayout'
import { useKeyboardShortcuts } from '~/lib/useKeyboardShortcuts'
import { cn } from '~/lib/utils'
import { useAuthStore } from '~/stores/auth'
import { useSearchOverlay } from '~/stores/searchOverlay'
import { useSidebar } from '~/stores/sidebar'
import { useTabBar } from '~/stores/tabBar'
import { useTvBar } from '~/stores/tvBar'

const tabs = [
	{ name: '(home)', href: '/', label: 'Home', icon: House },
	{ name: 'library', href: '/library', label: 'Library', icon: LibraryBig },
	{ name: 'lists', href: '/lists', label: 'Lists', icon: ListOrdered },
	{ name: 'settings', href: '/settings', label: 'Settings', icon: Settings },
] as const

/**
 * The main sections (spec 1.4): a floating tab bar on touch devices (phone, iPad — app and Safari),
 * a left sidebar with a mouse. Same routes either way. Search isn't a tab: it's an overlay over the
 * current page, opened by the round button next to the tab bar (or the sidebar, or `/`).
 */
export default function TabsLayout() {
	const desktop = useDesktopLayout()
	const sidebarHidden = useSidebar((state) => state.hidden)
	const insets = useSafeAreaInsets()
	useKeyboardShortcuts()

	const showSearch = useSearchOverlay((state) => state.show)
	const bottom = Math.max(insets.bottom, 12)
	const bar = usePhoneTabBar()
	// Tablet sideways: the tabs stand on the left (pages make room via useSidebarInset), and never fold
	const rail = useSideRail()
	const { height } = useWindowDimensions()
	// A page in select mode puts its selection bar here instead
	const selecting = useTabBar((state) => state.selecting)
	// Desktop: in Settings the sidebar lists the settings pages instead (like Stump)
	const pathname = usePathname()
	const inSettings = pathname === '/settings' || pathname.startsWith('/settings/')

	if (Platform.isTV) {
		return <TvTabs onSearch={showSearch} />
	}

	if (desktop) {
		return (
			<Tabs style={{ flex: 1 }}>
				{/* The pages use the window's whole width (their background runs under the sidebar); they keep their content clear of it */}
				<TabSlot style={{ flex: 1 }} />
				<TabList asChild>
					{/* Triggers must be direct children of this view, or expo-router doesn't find the routes.
					    Hidden (not removed) when put away: expo-router needs the tab list mounted */}
					<View
						className="squircle absolute bottom-2 left-2 top-2 w-56 gap-0.5 overflow-hidden rounded-xl border border-edge p-2"
						style={{ flexDirection: 'column', justifyContent: 'flex-start', alignItems: 'stretch', display: sidebarHidden ? 'none' : 'flex' }}
					>
						{/* Glass, like the phone tab bar: the page's colours glow through */}
						<Frosted glass className="absolute inset-0" />
						<AccountMenu sidebar />
						{inSettings ? <SidebarBack /> : <SidebarSearch onPress={showSearch} />}
						{tabs.map((tab) => (
							<TabTrigger key={tab.name} name={tab.name} href={tab.href} asChild>
								{/* Library and Lists are sections below instead; Settings is the cog at the foot (not shown while in Settings) */}
								<TabButton
									label={tab.label}
									icon={tab.icon}
									desktop
									rootHref={tab.href}
									variant={inSettings ? 'hidden' : tab.name === '(home)' ? 'row' : tab.name === 'settings' ? 'cog' : 'hidden'}
								/>
							</TabTrigger>
						))}
						{inSettings ? <SidebarSettings /> : <SidebarSections />}
					</View>
				</TabList>
				<SearchOverlay />
			</Tabs>
		)
	}

	if (rail) {
		// The rail and the search button under it, centred top to bottom
		const top = Math.max(insets.top + 8, (height - railHeight - 12 - 56) / 2)
		return (
			<Tabs style={{ flex: 1 }}>
				<TabSlot style={{ flex: 1 }} />
				<TabList asChild>
					<View
						pointerEvents={selecting ? 'none' : 'box-none'}
						style={{ position: 'absolute', left: 16, top, width: 60, height: railHeight, flexDirection: 'column', justifyContent: 'flex-start', padding: 6, gap: 4, display: selecting ? 'none' : 'flex' }}
					>
						<Frosted raised className="absolute inset-0 rounded-full border border-edge" />
						{tabs.map((tab) => (
							<TabTrigger key={tab.name} name={tab.name} href={tab.href} asChild>
								<RailTabButton label={tab.label} icon={tab.icon} rootHref={tab.href} />
							</TabTrigger>
						))}
					</View>
				</TabList>
				{!selecting && (
					<Pressable onPress={showSearch} aria-label="Search" role="button" className="absolute h-14 w-14" style={{ left: 18, top: top + railHeight + 12 }}>
						<FrostedCircle size={56}>
							<Icon as={Search} size={22} className="text-foreground" />
						</FrostedCircle>
					</Pressable>
				)}
				<SearchOverlay />
			</Tabs>
		)
	}

	return (
		// Outside Tabs: a wrapper inside would hide the tab list from expo-router
		<FoldContext.Provider value={bar.progress}>
			<Tabs style={{ flex: 1 }}>
				<TabSlot style={{ flex: 1 }} />
				{/* Floating over the page, which scrolls underneath (Screen leaves room at the bottom). The tab list
				    must sit right here and the triggers be its direct children, or expo-router doesn't find the routes */}
				<TabList asChild>
					{/* box-none: folded, the empty space beside the round button lets taps through to the page */}
					<View
						pointerEvents={selecting ? 'none' : 'box-none'}
						// Hidden, not removed, while selecting: expo-router needs the tab list mounted. display none, not only
						// see-through: its buttons would still take the taps meant for the selection bar
						style={{ position: 'absolute', left: 16, bottom, width: bar.fullWidth, height: barHeight, flexDirection: 'row', justifyContent: 'space-between', display: selecting ? 'none' : 'flex' }}
					>
						{/* The glass: shrinks to a circle when folded */}
						<Animated.View style={[{ position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: barHeight / 2, overflow: 'hidden' }, bar.glassStyle]}>
							<Frosted raised className="absolute inset-0 rounded-full border border-edge" />
						</Animated.View>
						{tabs.map((tab) => (
							<TabTrigger key={tab.name} name={tab.name} href={tab.href} asChild>
								<TabButton label={tab.label} icon={tab.icon} desktop={false} rootHref={tab.href} />
							</TabTrigger>
						))}
						{bar.folded && (
							<Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: barHeight, height: barHeight }, bar.foldedStyle]}>
								<Pressable onPress={bar.unfold} aria-label={`${bar.active.label}, show tabs`} role="button" className="flex-1 items-center justify-center">
									<Icon as={bar.active.icon} size={22} className="text-foreground" />
								</Pressable>
							</Animated.View>
						)}
					</View>
				</TabList>
				{!selecting && (
					<Pressable onPress={showSearch} aria-label="Search" role="button" className="absolute right-4 h-14 w-14" style={{ bottom: bottom + 2 }}>
						<FrostedCircle size={56}>
							<Icon as={Search} size={22} className="text-foreground" />
						</FrostedCircle>
					</Pressable>
				)}
				<SearchOverlay />
			</Tabs>
		</FoldContext.Provider>
	)
}

/**
 * TV: the navigation fixed along the top. The account avatar on the left; the phone's frosted pill (Home,
 * Library as a dropdown, Lists, Settings) and the round Search button centred together; the page's own
 * buttons (filter, options) on the right. Pages scroll under it and start below it (tvBarHeight).
 */
function TvTabs({ onSearch }: { onSearch: () => void }) {
	const actions = useTvBar((state) => state.actions)
	// The glass runs from the first tab's left edge to the last one's right edge (the tabs can't sit in a wrapper of their own)
	const [pillLeft, setPillLeft] = useState(0)
	const [pillRight, setPillRight] = useState(0)
	// The tabs' margin (m-1.5) and the pill's height
	const tabMargin = 0.375 * remSize
	const pillHeight = tv(barHeight)
	return (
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
	)
}

/**
 * TV: a tab in the pill, as on the phone: a grey icon, or a darker pill with its label for the current section
 * and for the tab the remote is on (it expands to show where you are).
 */
function TvPillContent({ label, icon, active, chevron }: { label: string; icon: LucideIcon; active?: boolean; chevron?: boolean }) {
	const focused = useContext(TVFocusedContext)
	const open = active || focused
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

/** Phone bar height: the tab buttons (48) and their margin. Folded, it's a circle this size. */
const barHeight = 60

/** Tablet sideways: the rail's height, four 48px buttons with 4px between them and 6px padding. */
const railHeight = 4 * 48 + 3 * 4 + 2 * 6

/** Tablet sideways: one tab in the rail, an icon; the active one on a darker round pill. Pressing the active tab goes back to its first page. */
const RailTabButton = forwardRef<ComponentRef<typeof Pressable>, TabTriggerSlotProps & { rootHref: Href; label: string; icon: LucideIcon }>(
	({ rootHref, label, icon, isFocused, onPress, ...props }, ref) => (
		<Pressable
			ref={ref}
			{...props}
			onPress={(event) => (isFocused ? router.dismissTo(rootHref) : onPress?.(event))}
			aria-label={label}
			// TabTrigger passes an inline row style, which beats classes on web
			style={{ justifyContent: 'center', alignItems: 'center' }}
			className={cn('h-12 w-12 rounded-full', isFocused && 'bg-black/10 dark:bg-black/50')}
		>
			<Icon as={icon} size={22} className={isFocused ? 'text-foreground' : 'text-foreground-muted'} />
		</Pressable>
	),
)
RailTabButton.displayName = 'RailTabButton'

/** How far the phone tab bar is folded, 0–1: the tab buttons fade with it. */
const FoldContext = createContext<SharedValue<number> | null>(null)

/**
 * Phones: the tab bar folds into a round button with only the active tab's icon while scrolling down a
 * page; a tap, scrolling up, the top of the page or another page unfolds it. The triggers stay mounted
 * while folded (expo-router needs them); they fade out and stop taking taps.
 */
function usePhoneTabBar() {
	const { width } = useWindowDimensions()
	const pathname = usePathname()
	const folded = useTabBar((state) => state.folded)
	const unfold = useTabBar((state) => state.unfold)
	const active = tabs.find((tab) => tab.href !== '/' && pathname.startsWith(tab.href)) ?? tabs[0]
	// Between the screen's left edge and the search button
	const fullWidth = width - 16 - (16 + 56 + 10)

	useEffect(() => {
		unfold()
	}, [pathname, unfold])

	const progress = useSharedValue(0)
	useEffect(() => {
		progress.value = withTiming(folded ? 1 : 0, { duration: 260, easing: Easing.out(Easing.cubic) })
	}, [folded, progress])
	// The glass shrinks to a circle; the tabs fade out in the first half, the folded icon in during the second
	const glassStyle = useAnimatedStyle(() => ({ width: fullWidth + (barHeight - fullWidth) * progress.value }))
	const foldedStyle = useAnimatedStyle(() => ({ opacity: Math.max(0, progress.value * 2 - 1) }))

	return { folded, unfold, active, fullWidth, progress, glassStyle, foldedStyle }
}

/** Desktop sidebar: opens the search overlay; shows the `/` shortcut. */
function SidebarSearch({ onPress }: { onPress: () => void }) {
	return (
		<Pressable onPress={onPress} role="button" aria-label="Search" className="squircle my-2 h-8 flex-row items-center gap-2.5 rounded-lg border border-edge bg-background-surface px-2.5 web:hover:border-edge-brand">
			<Icon as={Search} size={15} className="text-foreground-muted" />
			<Text size="sm" className="flex-1 text-foreground-muted">
				Search
			</Text>
			<View className="h-5 w-5 items-center justify-center rounded border border-edge">
				<Text className="text-foreground-muted" style={{ fontSize: 11, lineHeight: 14 }}>
					/
				</Text>
			</View>
		</Pressable>
	)
}

/**
 * Desktop sidebar, like Stump: folding sections under Home. Libraries (each library; admins can add one)
 * and Lists (Favorites, Want to read, smart lists and reading lists; a new smart list). Scrolls when long.
 */
function SidebarSections() {
	const libraries = useLibrariesList()
	const readingLists = useReadingListsList()
	const smartLists = useSmartListsList()
	const isAdmin = useAuthStore((state) => state.user?.isAdmin)
	return (
		<ScrollView className="-mx-2 flex-1" contentContainerClassName="gap-4 px-2 pb-12 pt-4" showsVerticalScrollIndicator={false}>
			<SidebarSection title="Libraries">
				{libraries.data?.map((library) => (
					<SidebarLink key={library.id} href={`/library/${library.id}`} icon={Library} label={library.name ?? ''} />
				))}
				{isAdmin && <SidebarCreate label="Create library" href="/settings/libraries/new" />}
			</SidebarSection>
			<SidebarSection title="Lists">
				<SidebarLink href="/lists/favorites" icon={Heart} label="Favorites" />
				<SidebarLink href="/lists/want-to-read" icon={BookmarkPlus} label="Want to read" />
				{smartLists.data?.map((list) => (
					<SidebarLink key={list.id} href={`/lists/smart/${list.id}`} icon={Sparkles} label={list.name ?? ''} />
				))}
				{readingLists.data?.map((list) => (
					<SidebarLink key={list.id} href={`/lists/reading-list/${list.id}`} icon={ListOrdered} label={list.name ?? ''} />
				))}
				<SidebarCreate label="Create smart list" href="/lists/smart/new" />
			</SidebarSection>
		</ScrollView>
	)
}

/** Desktop sidebar in Settings: back to the app (Home). */
function SidebarBack() {
	return (
		<Pressable
			onPress={() => router.navigate('/')}
			role="link"
			className="squircle my-2 h-8 flex-row items-center gap-2 rounded-lg px-2.5 web:hover:bg-background-surface-hover"
		>
			<Icon as={ChevronLeft} size={16} className="text-foreground-muted" />
			<Text size="sm" className="text-foreground-muted">
				Back
			</Text>
		</Pressable>
	)
}

/** Desktop sidebar in Settings: every settings page, grouped like the phone's Settings list; server pages for admins. */
function SidebarSettings() {
	const isAdmin = useAuthStore((state) => state.user?.isAdmin)
	return (
		<ScrollView className="-mx-2 flex-1" contentContainerClassName="gap-4 px-2 pb-4 pt-2" showsVerticalScrollIndicator={false}>
			<SidebarSection title="Settings">
				<SidebarLink href="/settings" exact icon={Palette} label="General" />
				<SidebarLink href="/settings/account" icon={UserRound} label="Account" />
				<SidebarLink href="/settings/stats" icon={ChartColumn} label="Reading stats" />
				<SidebarLink href="/settings/lists" icon={ListOrdered} label="Lists" />
				<SidebarLink href="/settings/app-passwords" icon={KeyRound} label="App passwords" />
			</SidebarSection>
			{isAdmin && (
				<SidebarSection title="Server">
					<SidebarLink href="/settings/server" icon={Server} label="Server" />
					<SidebarLink href="/settings/libraries" icon={LibraryBig} label="Libraries" />
					<SidebarLink href="/settings/users" icon={Users} label="Users" />
					<SidebarLink href="/settings/tags" icon={Tag} label="Tags" />
					<SidebarLink href="/settings/marked" icon={Trash2} label="Marked for deletion" />
					<SidebarLink href="/settings/jobs" icon={Activity} label="Jobs" />
					<SidebarLink href="/settings/logs" icon={ScrollText} label="Logs" />
				</SidebarSection>
			)}
		</ScrollView>
	)
}

/** A sidebar heading that folds its links away (a chevron on the right). */
function SidebarSection({ title, children }: { title: string; children: React.ReactNode }) {
	const [open, setOpen] = useState(true)
	return (
		<View className="gap-0.5">
			<Pressable onPress={() => setOpen(!open)} role="button" aria-expanded={open} className="mb-1 flex-row items-center px-2.5 web:hover:opacity-80">
				<Text size="xs" className="flex-1 font-semibold uppercase tracking-wider text-foreground-muted">
					{title}
				</Text>
				<Icon as={open ? ChevronUp : ChevronDown} size={14} className="text-foreground-muted" />
			</Pressable>
			{open && children}
		</View>
	)
}

/** One link in a sidebar section; highlighted while on its page or below it (`exact`: only on its page). */
function SidebarLink({ href, icon, label, exact }: { href: string; icon: LucideIcon; label: string; exact?: boolean }) {
	const pathname = usePathname()
	const active = pathname === href || (!exact && pathname.startsWith(`${href}/`))
	return (
		<Pressable
			onPress={() => router.navigate(href as Href)}
			role="link"
			className={cn('squircle h-8 flex-row items-center gap-2.5 rounded-lg px-2.5', active ? 'bg-background-surface-hover' : 'web:hover:bg-background-surface-hover')}
		>
			<Icon as={icon} size={16} className={active ? 'text-foreground-brand' : 'text-foreground-muted'} />
			<Text size="sm" numberOfLines={1} className={cn('flex-1', active ? 'font-medium text-foreground' : 'text-foreground-muted')}>
				{label}
			</Text>
		</Pressable>
	)
}

/** A dashed "Create …" button at the end of a sidebar section. */
function SidebarCreate({ label, href }: { label: string; href: string }) {
	return (
		<Pressable
			onPress={() => router.navigate(href as Href)}
			role="link"
			className="squircle mt-1 h-8 items-center justify-center rounded-lg border border-dashed border-edge web:hover:bg-background-surface-hover"
		>
			<Text size="sm" className="text-foreground-muted">
				{label}
			</Text>
		</Pressable>
	)
}

type TabButtonProps = TabTriggerSlotProps & {
	/** The tab's first page: pressing the tab you're already on goes back to it (like iOS). */
	rootHref: Href
	label: string
	icon: LucideIcon
	desktop: boolean
	/** Desktop: a sidebar row, the cog at the sidebar's foot (Settings), or not shown (a section instead). */
	variant?: 'row' | 'cog' | 'hidden'
}

const TabButton = forwardRef<ComponentRef<typeof Pressable>, TabButtonProps>(({ rootHref, label, icon, desktop, variant = 'row', isFocused, onPress, ...props }, ref) => {
	const press: typeof onPress = (event) => {
		if (isFocused) {
			router.dismissTo(rootHref)
		} else {
			onPress?.(event)
		}
	}
	const color = isFocused ? 'text-foreground-brand' : 'text-foreground-muted'

	if (desktop && variant === 'hidden') {
		return <Pressable ref={ref} {...props} style={{ display: 'none' }} />
	}

	if (desktop && variant === 'cog') {
		return (
			<Pressable
				ref={ref}
				{...props}
				onPress={press}
				aria-label={label}
				// At the sidebar's foot, over its scrolling sections (above them, or they take its clicks)
				style={{ position: 'absolute', left: 8, bottom: 8, zIndex: 1 }}
				className={cn('squircle h-8 w-8 items-center justify-center rounded-lg', isFocused ? 'bg-background-surface-hover' : 'web:hover:bg-background-surface-hover')}
			>
				<Icon as={icon} size={16} className={color} />
			</Pressable>
		)
	}

	if (desktop) {
		return (
			<Pressable
				ref={ref}
				{...props}
				onPress={press}
				// TabTrigger passes an inline row/space-between style, which beats classes on web
				style={{ justifyContent: 'flex-start' }}
				className={cn(
					'squircle h-8 flex-row items-center gap-2.5 rounded-lg px-2.5',
					isFocused ? 'bg-background-surface-hover' : 'web:hover:bg-background-surface-hover',
				)}
			>
				<Icon as={icon} size={16} className={color} />
				<Text size="sm" className={cn('font-medium', isFocused ? 'text-foreground' : 'text-foreground-muted')}>
					{label}
				</Text>
			</Pressable>
		)
	}

	// Phone: the active tab is a darker pill with its label (no accent colour); the others just a grey icon.
	// Folded, the buttons fade out and stop taking taps
	return <PhoneTabButton ref={ref} {...props} onPress={press} label={label} icon={icon} isFocused={isFocused} />
})
TabButton.displayName = 'TabButton'

type PhoneTabButtonProps = Omit<TabTriggerSlotProps, 'isFocused'> & { label: string; icon: LucideIcon; isFocused?: boolean }

const PhoneTabButton = forwardRef<ComponentRef<typeof Pressable>, PhoneTabButtonProps>(({ label, icon, isFocused, ...props }, ref) => {
	const folded = useTabBar((state) => state.folded)
	const fold = useContext(FoldContext)
	const fadeStyle = useAnimatedStyle(() => ({ opacity: fold ? Math.max(0, 1 - fold.value * 2) : 1 }))
	return (
		<Pressable
			ref={ref}
			{...props}
			aria-label={label}
			pointerEvents={folded ? 'none' : 'auto'}
			style={{ flexDirection: 'row', justifyContent: 'center' }}
			className={cn('m-1.5 h-12 rounded-full', !isFocused && 'flex-1')}
		>
			{/* The fade is its own view: class names don't reliably style an animated view */}
			<Animated.View style={[isFocused ? {} : { flex: 1 }, fadeStyle]}>
				<View
					style={{ flexDirection: 'row', justifyContent: 'center' }}
					className={cn('h-12 items-center gap-2 rounded-full', isFocused ? 'bg-black/10 px-4 dark:bg-black/50' : 'flex-1')}
				>
					<Icon as={icon} size={22} className={isFocused ? 'text-foreground' : 'text-foreground-muted'} />
					{isFocused && <Text className="text-sm font-semibold text-foreground">{label}</Text>}
				</View>
			</Animated.View>
		</Pressable>
	)
})
PhoneTabButton.displayName = 'PhoneTabButton'
