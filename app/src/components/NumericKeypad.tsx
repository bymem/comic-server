import { Pressable, View } from 'react-native'

import { Text } from '~/components/ui'

const rows = [
	['1', '2', '3'],
	['4', '5', '6'],
	['7', '8', '9'],
]
const size = 60

/**
 * A phone-style number keypad: round keys that darken at once when pressed. The bottom row is empty, 0,
 * and Delete once something is typed. A tint rather than frosted keys: a blur inside the sheet's blur
 * draws square corners in Chromium.
 */
export function NumericKeypad({ onPress, onDelete, canDelete, disabled }: { onPress: (digit: string) => void; onDelete: () => void; canDelete: boolean; disabled?: boolean }) {
	return (
		<View className="gap-2.5">
			{rows.map((row) => (
				<View key={row[0]} className="flex-row gap-[18px]">
					{row.map((digit) => (
						<Key key={digit} digit={digit} onPress={() => onPress(digit)} disabled={disabled} />
					))}
				</View>
			))}
			<View className="flex-row gap-[18px]">
				<View style={{ width: size, height: size }} />
				<Key digit="0" onPress={() => onPress('0')} disabled={disabled} />
				{canDelete ? (
					<Pressable onPress={onDelete} disabled={disabled} role="button" className="items-center justify-center active:opacity-50" style={{ width: size, height: size }}>
						<Text size="sm">Delete</Text>
					</Pressable>
				) : (
					<View style={{ width: size, height: size }} />
				)}
			</View>
		</View>
	)
}

function Key({ digit, onPress, disabled }: { digit: string; onPress: () => void; disabled?: boolean }) {
	return (
		<Pressable
			onPress={onPress}
			disabled={disabled}
			role="button"
			aria-label={digit}
			className="items-center justify-center rounded-full bg-black/10 active:bg-black/30 web:hover:bg-black/15 dark:bg-white/15 dark:active:bg-white/40 dark:web:hover:bg-white/20"
			style={{ width: size, height: size }}
		>
			<Text style={{ fontSize: 24, lineHeight: 28 }}>{digit}</Text>
		</Pressable>
	)
}
