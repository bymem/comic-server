import { type Href, router, usePathname } from 'expo-router'
import { TabList, Tabs, TabSlot, TabTrigger, type TabTriggerSlotProps } from 'expo-router/ui'
import { House, LibraryBig, ListOrdered, type LucideIcon, Search, Settings } from 'lucide-react-native'
import { type ComponentRef, forwardRef } from 'react'
import { Pressable, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { useLibrariesList } from '~/api/generated'
import { Avatar } from '~/components/Avatar'
import { Frosted } from '~/components/Frosted'
import { SearchOverlay } from '~/components/search/SearchOverlay'
import { Icon, Text } from '~/components/ui'
import { useDesktopLayout } from '~/lib/useDesktopLayout'
import { useKeyboardShortcuts } from '~/lib/useKeyboardShortcuts'
import { cn } from '~/lib/utils'
import { useAuthStore } from '~/stores/auth'
import { useSearchOverlay } from '~/stores/searchOverlay'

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
		<Tabs style={{ flex: 1 }}>
			<TabSlot style={{ flex: 1 }} />
			{/* Floating over the page, which scrolls underneath (Screen leaves room at the bottom) */}
			<TabList asChild>
				<View className="absolute left-4" style={{ bottom, right: 16 + 56 + 10, flexDirection: 'row', justifyContent: 'space-between' }}>
					<Frosted className="absolute inset-0 rounded-full border border-edge" />
					{tabs.map((tab) => (
						<TabTrigger key={tab.name} name={tab.name} href={tab.href} asChild>
							<TabButton label={tab.label} icon={tab.icon} desktop={false} rootHref={tab.href} />
						</TabTrigger>
					))}
				</View>
			</TabList>
			<Pressable onPress={showSearch} aria-label="Search" role="button" className="absolute right-4 h-14 w-14" style={{ bottom: bottom + 2 }}>
				<Frosted className="h-14 w-14 items-center justify-center rounded-full border border-edge">
					<Icon as={Search} size={22} className="text-foreground" />
				</Frosted>
			</Pressable>
			<SearchOverlay />
		</Tabs>
	)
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

	// Phone: the active tab is a filled pill with its label; the others just an icon
	return (
		<Pressable
			ref={ref}
			{...props}
			onPress={press}
			aria-label={label}
			style={{ flexDirection: 'row', justifyContent: 'center' }}
			className={cn('m-1.5 h-12 items-center gap-2 rounded-full', isFocused ? 'bg-fill-brand px-4' : 'flex-1')}
		>
			<Icon as={icon} size={22} className={isFocused ? 'text-foreground-on-fill' : 'text-foreground-muted'} />
			{isFocused && <Text className="text-sm font-semibold text-foreground-on-fill">{label}</Text>}
		</Pressable>
	)
})
TabButton.displayName = 'TabButton'
