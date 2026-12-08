import { type Href, router, usePathname } from 'expo-router'
import { TabList, Tabs, TabSlot, TabTrigger, type TabTriggerSlotProps } from 'expo-router/ui'
import { House, LibraryBig, ListOrdered, type LucideIcon, Search, Settings } from 'lucide-react-native'
import { type ComponentRef, createContext, forwardRef, useContext, useEffect } from 'react'
import { Pressable, View, useWindowDimensions } from 'react-native'
import Animated, { Easing, type SharedValue, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { useLibrariesList } from '~/api/generated'
import { Avatar } from '~/components/Avatar'
import { Frosted } from '~/components/Frosted'
import { FrostedCircle } from '~/components/FrostedCircle'
import { SearchOverlay } from '~/components/search/SearchOverlay'
import { Icon, Text } from '~/components/ui'
import { useDesktopLayout } from '~/lib/useDesktopLayout'
import { useKeyboardShortcuts } from '~/lib/useKeyboardShortcuts'
import { cn } from '~/lib/utils'
import { useAuthStore } from '~/stores/auth'
import { useSearchOverlay } from '~/stores/searchOverlay'
import { useTabBar } from '~/stores/tabBar'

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
	const insets = useSafeAreaInsets()
	useKeyboardShortcuts()

	const showSearch = useSearchOverlay((state) => state.show)
	const bottom = Math.max(insets.bottom, 12)
	const bar = usePhoneTabBar()
	// A page in select mode puts its selection bar here instead
	const selecting = useTabBar((state) => state.selecting)

	if (desktop) {
		return (
			<Tabs style={{ flex: 1, flexDirection: 'row-reverse' }}>
				<View style={{ flex: 1 }}>
					<TabSlot style={{ flex: 1 }} />
					<SearchOverlay />
				</View>
				<TabList asChild>
					{/* Triggers must be direct children of this view, or expo-router doesn't find the routes */}
					<View className="w-60 gap-1 border-r border-edge bg-sidebar p-3" style={{ flexDirection: 'column', justifyContent: 'flex-start', alignItems: 'stretch' }}>
						<Text className="mb-4 px-3 pt-2 text-xl font-extrabold text-foreground-brand">Comic Server</Text>
						<SidebarSearch onPress={showSearch} />
						{tabs.map((tab) => [
							<TabTrigger key={tab.name} name={tab.name} href={tab.href} asChild>
								<TabButton label={tab.label} icon={tab.icon} desktop rootHref={tab.href} />
							</TabTrigger>,
							tab.name === 'library' && <SidebarLibraries key="libraries" />,
						])}
						<SidebarUser />
					</View>
				</TabList>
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
						// Hidden, not removed, while selecting: expo-router needs the tab list mounted
						style={{ position: 'absolute', left: 16, bottom, width: bar.fullWidth, height: barHeight, flexDirection: 'row', justifyContent: 'space-between', opacity: selecting ? 0 : 1 }}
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

/** Phone bar height: the tab buttons (48) and their margin. Folded, it's a circle this size. */
const barHeight = 60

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
		<Pressable onPress={onPress} role="button" aria-label="Search" className="squircle mb-2 flex-row items-center gap-3 rounded-full border border-edge bg-background-surface px-3 py-2 web:hover:border-edge-brand">
			<Icon as={Search} size={16} className="text-foreground-muted" />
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

/** Desktop sidebar: each library under Library, one click away. */
function SidebarLibraries() {
	const libraries = useLibrariesList()
	const pathname = usePathname()
	if (!libraries.data?.length) {
		return null
	}

	return (
		<View className="mb-1 ml-5 gap-0.5 border-l border-edge pl-2">
			{libraries.data.map((library) => {
				const active = pathname === `/library/${library.id}`
				return (
					<Pressable
						key={library.id}
						onPress={() => router.navigate(`/library/${library.id}` as Href)}
						role="link"
						className={cn('squircle rounded-md px-3 py-1.5', active ? 'bg-background-surface-hover' : 'web:hover:bg-background-surface-hover')}
					>
						<Text size="sm" numberOfLines={1} className={active ? 'text-foreground' : 'text-foreground-muted'}>
							{library.name}
						</Text>
					</Pressable>
				)
			})}
		</View>
	)
}

/** Desktop sidebar: who is signed in, at the bottom; opens the account page. */
function SidebarUser() {
	const user = useAuthStore((state) => state.user)
	if (!user) {
		return null
	}

	return (
		<Pressable
			onPress={() => router.navigate('/settings/account')}
			role="link"
			aria-label="Account"
			className="squircle mt-auto flex-row items-center gap-3 rounded-lg px-3 py-2 web:hover:bg-background-surface-hover"
		>
			<Avatar user={user} size={28} />
			<Text size="sm" numberOfLines={1} className="flex-1 font-medium">
				{user.username}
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
}

const TabButton = forwardRef<ComponentRef<typeof Pressable>, TabButtonProps>(({ rootHref, label, icon, desktop, isFocused, onPress, ...props }, ref) => {
	const press: typeof onPress = (event) => {
		if (isFocused) {
			router.dismissTo(rootHref)
		} else {
			onPress?.(event)
		}
	}
	const color = isFocused ? 'text-foreground-brand' : 'text-foreground-muted'

	if (desktop) {
		return (
			<Pressable
				ref={ref}
				{...props}
				onPress={press}
				// TabTrigger passes an inline row/space-between style, which beats classes on web
				style={{ justifyContent: 'flex-start' }}
				className={cn(
					'squircle flex-row items-center gap-3 rounded-lg px-3 py-2',
					isFocused ? 'bg-background-surface-hover' : 'web:hover:bg-background-surface-hover',
				)}
			>
				<Icon as={icon} size={18} className={color} />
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
