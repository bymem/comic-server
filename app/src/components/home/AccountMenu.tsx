import { router } from 'expo-router'
import { ArrowLeftRight, LogOut, Settings, type LucideIcon } from 'lucide-react-native'
import { type ComponentRef, useRef, useState } from 'react'
import { Modal, Pressable, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { Avatar } from '~/components/Avatar'
import { Frosted } from '~/components/Frosted'
import { Icon, Text } from '~/components/ui'
import { cn } from '~/lib/utils'
import { useAuthStore } from '~/stores/auth'

/** The same frosted circle as the tab bar's Search button, with the avatar inside it. */
const buttonSize = 56
const avatarSize = 40

/** The signed-in user's avatar; opens a small menu: Switch user, Settings, Log out. */
export function AccountMenu() {
	const user = useAuthStore((state) => state.user)
	const logout = useAuthStore((state) => state.logout)
	const insets = useSafeAreaInsets()
	const { width } = useWindowDimensions()
	const button = useRef<ComponentRef<typeof View>>(null)
	const [open, setOpen] = useState(false)
	// Where the menu drops down from: below the button, wherever the page put it
	const [anchor, setAnchor] = useState({ top: 0, right: 16 })
	if (!user) {
		return null
	}

	const pick = (action: () => void) => () => {
		setOpen(false)
		action()
	}

	return (
		<>
			<Pressable
				onPress={() => {
					button.current?.measureInWindow((x, y, w, h) => setAnchor({ top: y + h + 8, right: Math.max(8, width - x - w) }))
					setOpen(true)
				}}
				role="button"
				aria-label="Account"
				className="web:hover:opacity-80"
			>
				<View ref={button}>
					<Frosted raised className="items-center justify-center rounded-full border border-edge" style={{ width: buttonSize, height: buttonSize }}>
						<Avatar user={user} size={avatarSize} />
					</Frosted>
				</View>
			</Pressable>

			{open && (
				<Modal transparent animationType="fade" onRequestClose={() => setOpen(false)}>
					<Pressable className="flex-1" onPress={() => setOpen(false)} aria-label="Close menu">
						<Frosted
							intensity={60}
							opacity={0.8}
							className="squircle absolute w-60 rounded-2xl border border-edge p-1.5"
							style={{ top: anchor.top || insets.top + 16 + buttonSize + 8, right: anchor.right }}
						>
							<View role="menu" aria-label="Account">
								<View className="flex-row items-center gap-3 px-3 py-2.5">
									<Avatar user={user} size={32} />
									<Text numberOfLines={1} className="flex-1 font-semibold">
										{user.username}
									</Text>
								</View>
								<View className="mx-3 my-1 h-px bg-edge" />
								{/* Logging out keeps you on this device's "Who's reading?", so it's also how to switch */}
								<MenuItem icon={ArrowLeftRight} label="Switch user" onPress={pick(logout)} />
								<MenuItem icon={Settings} label="Settings" onPress={pick(() => router.navigate('/settings'))} />
								<MenuItem icon={LogOut} label="Log out" destructive onPress={pick(logout)} />
							</View>
						</Frosted>
					</Pressable>
				</Modal>
			)}
		</>
	)
}

function MenuItem({ icon, label, destructive, onPress }: { icon: LucideIcon; label: string; destructive?: boolean; onPress: () => void }) {
	return (
		<Pressable
			onPress={onPress}
			role="menuitem"
			className="squircle flex-row items-center gap-3 rounded-xl px-3 py-2.5 active:bg-background-surface-hover web:hover:bg-background-surface-hover"
		>
			<Icon as={icon} size={18} className={cn(destructive ? 'text-fill-danger' : 'text-foreground')} />
			<Text className={cn(destructive && 'text-fill-danger')}>{label}</Text>
		</Pressable>
	)
}
