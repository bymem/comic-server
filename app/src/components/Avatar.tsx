import { Image } from 'expo-image'
import { View } from 'react-native'

import { Text } from '~/components/ui'
import { imageSource } from '~/lib/server'
import { tv } from '~/lib/tvScale'

type AvatarUser = { id?: string; username?: string | null; avatarUpdatedAt?: string | null }

// Soft background colours for initials avatars, picked by username so each person keeps theirs
const colors = ['#c2410c', '#0f766e', '#7c3aed', '#be123c', '#1d4ed8', '#4d7c0f', '#a16207', '#0e7490']

/** A user's profile picture, or their initial on a colour (spec 5.7). */
export function Avatar({ user, size: phoneSize = 40 }: { user: AvatarUser; size?: number }) {
	// TV: larger, like the text
	const size = tv(phoneSize)
	const name = user.username ?? '?'
	const style = { width: size, height: size, borderRadius: size / 2 }

	if (user.avatarUpdatedAt && user.id) {
		return (
			<Image
				source={imageSource(`/api/v1/users/${user.id}/avatar?v=${new Date(user.avatarUpdatedAt).getTime()}`)}
				style={style}
				accessibilityIgnoresInvertColors
				alt=""
			/>
		)
	}

	const color = colors[[...name].reduce((sum, char) => sum + char.charCodeAt(0), 0) % colors.length]
	return (
		<View style={[style, { backgroundColor: color }]} className="items-center justify-center" aria-hidden>
			<Text style={{ fontSize: size * 0.42, lineHeight: size * 0.5, color: 'white' }} className="font-semibold">
				{name.charAt(0).toUpperCase()}
			</Text>
		</View>
	)
}
