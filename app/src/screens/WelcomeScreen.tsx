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
import { useLoginLift, useNoZoom, useSmallViewport } from '~/hooks/useLoginPage'
import { useWelcome } from '~/hooks/useWelcome'
import { native } from '~/lib/server'
import { cn } from '~/lib/utils'

/**
 * The login page (spec 5.3): a comic collage, the headline, and everyone who has logged in on this device
 * as avatars. An avatar opens the PIN sheet (or the password form without a PIN); "Sign in" is the password
 * form for anyone else; "Edit" removes people from this device. (TV: WelcomeScreen.tv.tsx.)
 */
export function WelcomeScreen() {
	const insets = useSafeAreaInsets()
	const { deviceUsers, changeServer, noServer, open, setOpen, editing, setEditing, pick } = useWelcome()

	useNoZoom()
	const smallViewport = useSmallViewport()
	const lift = useLoginLift()

	return (
		<LoginFrame>
			<View className="flex-1 bg-background">
				<CollageBackground />
				<ScrollView
					contentContainerStyle={{
						flexGrow: 1,
						justifyContent: 'flex-end',
						paddingBottom: Math.max(insets.bottom, 12) + lift,
						// Safari's floating bottom bar mustn't cover Edit on first load (the collage still fills the screen)
						...smallViewport,
					}}
				>
					{/* Hidden while a sheet is open: the glass shows only the collage, not a red smear of the pill */}
					<View className="w-full max-w-md gap-6 self-center px-6" style={{ opacity: open ? 0 : 1 }}>
						<View className="gap-2">
							<Text className="text-center text-2xl font-extrabold tablet:text-3xl">Your comics, at your fingertips</Text>
							<Text className="text-center text-foreground-muted">Your own comic server, wherever you read.</Text>
						</View>

						{deviceUsers.length > 0 && (
							<View className="flex-row flex-wrap justify-center gap-5">
								{deviceUsers.map((user) => (
									<Pressable
										key={user.id}
										onPress={() => pick(user)}
										className="w-16 items-center gap-1.5 web:hover:opacity-80"
										role="button"
										aria-label={editing ? `Remove ${user.username}` : (user.username ?? '')}
									>
										{({ focused }) => (
											<>
												{/* Keyboard focus: the avatar grows and lights up */}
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
								<Button variant="brand" className="h-12 w-full rounded-full" onPress={changeServer}>
									<Text>Get started</Text>
								</Button>
							) : (
								!editing && (
									<Button variant="brand" className="h-12 w-full rounded-full" onPress={() => setOpen({ password: '' })}>
										<Text>Sign in</Text>
									</Button>
								)
							)}
							{deviceUsers.length > 0 && <TextLink label={editing ? 'Done' : 'Edit'} onPress={() => setEditing(!editing)} className="px-3 py-1.5" />}
							{/* Apps: the server is set on the first page; this goes back to it */}
							{native && !noServer && !editing && <TextLink label="Change server" muted onPress={changeServer} className="px-3 py-1.5" />}
						</View>
					</View>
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
