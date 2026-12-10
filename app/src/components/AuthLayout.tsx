import type { ReactNode } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { CollageBackground, LoginFrame } from '~/components/CollageBackground'
import { Frosted } from '~/components/Frosted'
import { Text } from '~/components/ui'
import { useLoginLift, useNoZoom, useSmallViewport, useWebKeyboard } from '~/hooks/useLoginPage'

type Props = {
	title: string
	description?: string
	children: ReactNode
}

/**
 * First-run setup and "Set a PIN?": the login page's look. The comic collage, and the headline and form in a
 * frosted panel near the bottom, clear of Safari's bar and lifted above the keyboard.
 */
export function AuthLayout({ title, description, children }: Props) {
	const insets = useSafeAreaInsets()
	const keyboard = useWebKeyboard()
	useNoZoom()
	const smallViewport = useSmallViewport()
	const lift = useLoginLift()

	return (
		<LoginFrame>
			<KeyboardAvoidingView className="flex-1 bg-background" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
				<CollageBackground />
				<ScrollView
					contentContainerStyle={{
						flexGrow: 1,
						justifyContent: 'flex-end',
						paddingTop: insets.top + 20,
						paddingBottom: keyboard > 0 ? keyboard + 12 : Math.max(insets.bottom, 20) + lift,
						...smallViewport,
					}}
					keyboardShouldPersistTaps="handled"
				>
					<View className="w-full max-w-md self-center px-5">
						{/* The headline on the glass too: long forms push it up over the brightest part of the collage */}
						<Frosted glass className="gap-4 rounded-[32px] border border-edge p-5">
							<View className="gap-1.5 pb-1">
								<Text className="text-center text-2xl font-extrabold tablet:text-3xl">{title}</Text>
								{description && <Text className="text-center text-foreground-muted">{description}</Text>}
							</View>
							{children}
						</Frosted>
					</View>
				</ScrollView>
			</KeyboardAvoidingView>
		</LoginFrame>
	)
}
