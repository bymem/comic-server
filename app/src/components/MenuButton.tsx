import { Check, Ellipsis, type LucideIcon } from 'lucide-react-native'
import { type ComponentRef, createContext, type ReactNode, useContext, useRef, useState } from 'react'
import { Modal, Platform, Pressable as RNPressable, View, useWindowDimensions } from 'react-native'

import { Frosted } from '~/components/Frosted'
import { FrostedCircle } from '~/components/FrostedCircle'
import { Icon, Text } from '~/components/ui'
import { Pressable } from '~/components/ui/pressable'
import { cn } from '~/lib/utils'

/** The menu's width (w-60). */
const menuWidth = 240

/** Closes the open menu; menu items call it before their action. */
const CloseContext = createContext(() => {})

type Props = {
	/** Read by screen readers, for the button and the menu. */
	label: string
	/** What sits inside the frosted circle (an avatar, an icon). */
	children: ReactNode
	/** The menu's rows: MenuItem, MenuHeading, MenuDivider or anything else. */
	menu: ReactNode
	/** The circle's size (56 next to the tab bar's Search, 44 next to a back button). */
	size?: number
	/** The button is `children` as they are, no circle (the desktop sidebar's account row), styled by `className`. */
	bare?: boolean
	className?: string
	/** The menu opens upwards from the button's left edge (a button at the foot of the screen). A bare button's menu drops from its left edge. */
	up?: boolean
	/** TV: how the button shows the remote is on it (see Pressable); the TV bar's Library pill expands itself. */
	tvFocus?: 'lift' | 'self'
}

/** A round frosted button that drops a small frosted menu down from itself (Home's account menu, a library's options). */
export function MenuButton({ label, children, menu, size = 56, bare, className, up, tvFocus }: Props) {
	const { width, height } = useWindowDimensions()
	const button = useRef<ComponentRef<typeof View>>(null)
	const [open, setOpen] = useState(false)
	// Where the menu drops down from: below the button (or above it), wherever the page put it
	const [anchor, setAnchor] = useState<{ top?: number; bottom?: number; left?: number; right?: number }>({ top: 0, right: 16 })

	return (
		<>
			<Pressable
				onPress={() => {
					button.current?.measureInWindow((x, y, w, h) =>
						setAnchor(
							up
								? { bottom: height - y + 8, left: Math.max(8, x) }
								: // A bare button drops its menu from its left edge, kept on screen
									bare
									? { top: y + h + 8, left: Math.max(8, Math.min(x, width - menuWidth - 8)) }
									: // A round button in the left half (the TV bar's avatar) opens rightwards from its left edge,
										// one in the right half leftwards from its right edge
										x + w / 2 < width / 2
										? { top: y + h + 8, left: Math.max(8, x) }
										: { top: y + h + 8, right: Math.max(8, width - x - w) },
						),
					)
					setOpen(true)
				}}
				role="button"
				aria-label={label}
				className={cn(!bare && 'web:hover:opacity-80', className)}
				tvFocus={tvFocus}
			>
				<View ref={button} className={cn(bare && 'flex-1 flex-row items-center gap-3')}>
					{bare ? children : <FrostedCircle size={size}>{children}</FrostedCircle>}
				</View>
			</Pressable>

			{open && (
				<Modal transparent animationType="fade" onRequestClose={() => setOpen(false)}>
					{/* TV: the area around the menu takes no focus, the remote moves only between its rows (Menu closes it) */}
					<RNPressable className="flex-1" onPress={() => setOpen(false)} aria-label="Close menu" focusable={!Platform.isTV}>
						<Frosted glass className="squircle absolute w-60 rounded-2xl border border-edge p-1.5" style={anchor}>
							<View role="menu" aria-label={label}>
								<CloseContext.Provider value={() => setOpen(false)}>{menu}</CloseContext.Provider>
							</View>
						</Frosted>
					</RNPressable>
				</Modal>
			)}
		</>
	)
}

type ItemProps = {
	label: string
	icon?: LucideIcon
	destructive?: boolean
	/** Shows a check on the right (the current choice in a group like Sort by). */
	checked?: boolean
	/** Instead of the check: another icon, e.g. the sort direction's arrow. */
	checkIcon?: LucideIcon
	onPress: () => void
}

/** One row of a MenuButton's menu; closes the menu, then runs its action. */
export function MenuItem({ icon, label, destructive, checked, checkIcon = Check, onPress }: ItemProps) {
	const close = useContext(CloseContext)
	return (
		<Pressable
			onPress={() => {
				close()
				onPress()
			}}
			role="menuitem"
			aria-checked={checked}
			className="squircle flex-row items-center gap-3 rounded-xl px-3 py-2.5 active:bg-background-surface-hover web:hover:bg-background-surface-hover"
			// TV: the row the remote is on lights up
			tvFocus="row"
		>
			{icon && <Icon as={icon} size={18} className={cn(destructive ? 'text-fill-danger' : 'text-foreground')} />}
			<Text className={cn('flex-1', destructive && 'text-fill-danger')}>{label}</Text>
			{checked && <Icon as={checkIcon} size={18} className="text-foreground" />}
		</Pressable>
	)
}

/** A small heading over a group of menu items, e.g. "Sort by". */
export function MenuHeading({ children }: { children: string }) {
	return (
		<Text size="sm" className="px-3 pb-1 pt-2 text-foreground-muted">
			{children}
		</Text>
	)
}

/** A thin line between groups of menu items. */
export function MenuDivider() {
	return <View className="mx-3 my-1 h-px bg-edge" />
}

/** A page header's "…" button and its menu (Select books, Mark all read, …). */
export function MoreMenu({ children }: { children: ReactNode }) {
	return (
		<MenuButton label="More" size={44} menu={children}>
			<Icon as={Ellipsis} size={20} className="text-foreground" />
		</MenuButton>
	)
}
