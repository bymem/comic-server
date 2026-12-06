import { type Href, router, usePathname } from 'expo-router'
import { TabList, Tabs, TabSlot, TabTrigger, type TabTriggerSlotProps } from 'expo-router/ui'
import { House, LibraryBig, ListOrdered, type LucideIcon, Search, Settings } from 'lucide-react-native'
import { type ComponentRef, forwardRef } from 'react'
import { Pressable, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { useLibrariesList } from '~/api/generated'
import { Avatar } from '~/components/Avatar'
import { Icon, Text } from '~/components/ui'
import { useDesktopLayout } from '~/lib/useDesktopLayout'
import { useKeyboardShortcuts } from '~/lib/useKeyboardShortcuts'
import { cn } from '~/lib/utils'
import { useAuthStore } from '~/stores/auth'

const tabs = [
	{ name: '(home)', href: '/', label: 'Home', icon: House },
	{ name: 'library', href: '/library', label: 'Library', icon: LibraryBig },
	{ name: 'search', href: '/search', label: 'Search', icon: Search },
	{ name: 'lists', href: '/lists', label: 'Lists', icon: ListOrdered },
	{ name: 'settings', href: '/settings', label: 'Settings', icon: Settings },
] as const

/**
 * The five main sections (spec 1.4): a bottom tab bar on touch devices (phone, iPad — app and Safari),
 * a left sidebar with a mouse. Same routes either way.
 */
export default function TabsLayout() {
	const desktop = useDesktopLayout()
	const insets = useSafeAreaInsets()
	useKeyboardShortcuts()

	return (
		<Tabs style={{ flex: 1, flexDirection: desktop ? 'row-reverse' : 'column' }}>
			<TabSlot style={{ flex: 1 }} />
			<TabList asChild>
				{/* Triggers must be direct children of this view, or expo-router doesn't find the routes */}
				<View
					className={cn(desktop ? 'w-60 gap-1 border-r border-edge bg-sidebar p-3' : 'border-t border-edge bg-background px-2 pt-1')}
					style={
						desktop
							? { flexDirection: 'column', justifyContent: 'flex-start', alignItems: 'stretch' }
							: { flexDirection: 'row', justifyContent: 'space-around', paddingBottom: Math.max(insets.bottom, 4) }
					}
				>
					{desktop && (
						<Text className="mb-4 px-3 pt-2 text-lg font-bold text-foreground-brand">Comic Server</Text>
					)}
					{tabs.map((tab) => [
						<TabTrigger key={tab.name} name={tab.name} href={tab.href} asChild>
							<TabButton label={tab.label} icon={tab.icon} desktop={desktop} rootHref={tab.href} />
						</TabTrigger>,
						desktop && tab.name === 'library' && <SidebarLibraries key="libraries" />,
					])}
					{desktop && <SidebarUser />}
				</View>
			</TabList>
		</Tabs>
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

	return (
		<Pressable
			ref={ref}
			{...props}
			onPress={press}
			style={{ flexDirection: 'column', justifyContent: 'center' }}
			className="min-h-12 flex-1 items-center gap-0.5 py-1"
		>
			<Icon as={icon} size={24} className={color} />
			<Text className={cn('text-[11px] font-medium', color)}>{label}</Text>
		</Pressable>
	)
})
TabButton.displayName = 'TabButton'
