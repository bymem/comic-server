import { X } from 'lucide-react-native'
import { Pressable, ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { Avatar } from '~/components/Avatar'
import { CollageBackground, LoginFrame } from '~/components/CollageBackground'
import { PasswordPanel, PinPanel } from '~/components/LoginPanels'
import { LoginSheet } from '~/components/LoginSheet'
import { TextLink } from '~/components/TextLink'
import { Button, Icon, Text } from '~/components/ui'
import { FocusOverlay } from '~/components/ui/pressable'
import { useWelcome } from '~/hooks/useWelcome'
import { native } from '~/lib/server'
import { cn } from '~/lib/utils'
import { useTVBack } from '~/lib/useTVMenuKey'
import { useAuthStore } from '~/stores/auth'

/**
 * TV (WelcomeScreen.tsx elsewhere): the login page over the whole screen, no card: the words at the top, the people
 * in the middle, the buttons at the foot. Back after leaving the app (or a new launch) it asks "Picking back up?"
 * with the remote on whoever was on last.
 */
export function WelcomeScreen() {
	const insets = useSafeAreaInsets()
	const { deviceUsers, changeServer, noServer, open, setOpen, editing, setEditing, pick } = useWelcome()
	const lastUserId = useAuthStore((state) => state.lastUserId)
	const pickingBackUp = deviceUsers.some((user) => user.id === lastUserId)
	// Menu ends Edit (as Done does) instead of leaving the app
	useTVBack(editing, () => setEditing(false))

	return (
		<LoginFrame>
			<View className="flex-1 bg-background">
				<CollageBackground />
				<ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'flex-start', paddingBottom: Math.max(insets.bottom, 12) }}>
					{/* Left out while a sheet is open, so the remote can't land on it behind the sheet */}
					{!open && (
						<View className="w-full flex-1 justify-between gap-6 self-center px-16 py-16">
							<View className="gap-2">
								<Text className="text-center text-4xl font-extrabold tablet:text-4xl">{pickingBackUp ? 'Picking back up?' : 'Your comics, at your fingertips'}</Text>
								<Text className="text-center text-foreground-muted">{pickingBackUp ? 'Pick yourself to carry on.' : 'Your own comic server, wherever you read.'}</Text>
							</View>

							{deviceUsers.length > 0 && (
								<View className="flex-row flex-wrap justify-center gap-5">
									{deviceUsers.map((user) => (
										<Pressable
											key={user.id}
											onPress={() => pick(user)}
											// The remote starts on whoever was on last
											hasTVPreferredFocus={pickingBackUp && user.id === lastUserId}
											className="w-16 items-center gap-1.5"
											role="button"
											aria-label={editing ? `Remove ${user.username}` : (user.username ?? '')}
										>
											{({ focused }) => (
												<>
													{/* The avatar the remote is on grows and lights up */}
													<View className="rounded-full p-0.5" style={focused ? { transform: [{ scale: 1.12 }] } : undefined}>
														<Avatar user={user} size={52} />
														{focused && <FocusOverlay className="inset-0.5 rounded-full" />}
														{editing && (
															<View className="absolute -right-1 -top-1 h-6 w-6 items-center justify-center rounded-full bg-fill-danger">
																<Icon as={X} size={14} className="text-white" />
															</View>
														)}
													</View>
													<Text size="sm" className={cn('text-center font-medium', focused && 'font-bold')} numberOfLines={1}>
														{user.username}
													</Text>
												</>
											)}
										</Pressable>
									))}
								</View>
							)}

							<View className="items-center gap-1">
								{noServer ? (
									<Button variant="brand" className="h-12 w-96 rounded-full" onPress={changeServer} hasTVPreferredFocus>
										<Text>Get started</Text>
									</Button>
								) : (
									!editing && (
										<Button variant="brand" className="h-12 w-96 rounded-full" onPress={() => setOpen({ password: '' })}>
											<Text>Sign in</Text>
										</Button>
									)
								)}
								{deviceUsers.length > 0 && <TextLink label={editing ? 'Done' : 'Edit'} onPress={() => setEditing(!editing)} className="px-3 py-1.5" />}
								{native && !noServer && !editing && <TextLink label="Change server" muted onPress={changeServer} className="px-3 py-1.5" />}
							</View>
						</View>
					)}
				</ScrollView>

				{open && 'pin' in open && (
					<LoginSheet heading={open.pin.username ?? ''} onClose={() => setOpen(null)}>
						<PinPanel user={open.pin} onUsePassword={() => setOpen({ password: open.pin.username ?? '' })} />
					</LoginSheet>
				)}
				{open && 'password' in open && (
					<LoginSheet heading="Sign in" onClose={() => setOpen(null)}>
						<PasswordPanel username={open.password} />
					</LoginSheet>
				)}
			</View>
		</LoginFrame>
	)
}
