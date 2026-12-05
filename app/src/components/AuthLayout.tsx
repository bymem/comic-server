import type { ReactNode } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native'

import { Text } from '~/components/ui'

type Props = {
	title: string
	description?: string
	children: ReactNode
}

/** Centred column for login and first-run setup; the same on phone, tablet and desktop. */
export function AuthLayout({ title, description, children }: Props) {
	return (
		<KeyboardAvoidingView className="flex-1 bg-background" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
			<ScrollView contentContainerClassName="flex-grow items-center justify-center p-6" keyboardShouldPersistTaps="handled">
				<View className="w-full max-w-md gap-6">
					<View className="gap-2">
						<Text size="sm" className="font-medium uppercase tracking-wider text-foreground-brand">
							Comic Server
						</Text>
						<Text size="2xl" className="font-bold">
							{title}
						</Text>
						{description && <Text className="text-foreground-muted">{description}</Text>}
					</View>
					{children}
				</View>
			</ScrollView>
		</KeyboardAvoidingView>
	)
}
