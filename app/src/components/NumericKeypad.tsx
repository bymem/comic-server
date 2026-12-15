import { Platform, Pressable, View } from 'react-native'

import { Text } from '~/components/ui'
import { useFocusTint } from '~/components/ui/pressable'
import { useTVFocus } from '~/lib/tvFocus'
import { tv } from '~/lib/tvScale'
import { cn } from '~/lib/utils'

const rows = [
	['1', '2', '3'],
	['4', '5', '6'],
	['7', '8', '9'],
]
// TV: larger, like the text
const size = tv(60)

/**
 * A phone-style number keypad: round keys that darken at once when pressed. The bottom row is empty, 0,
 * and Delete once something is typed. A tint rather than frosted keys: a blur inside the sheet's blur
 * draws square corners in Chromium.
 */
export function NumericKeypad({ onPress, onDelete, canDelete, disabled }: { onPress: (digit: string) => void; onDelete: () => void; canDelete: boolean; disabled?: boolean }) {
	return (
		<View className="gap-2.5">
			{rows.map((row) => (
				<View key={row[0]} className="flex-row gap-7">
					{row.map((digit) => (
						// TV: the keypad opens over the page, where nothing has the remote's focus: 1 takes it
						<Key key={digit} digit={digit} onPress={() => onPress(digit)} disabled={disabled} preferredFocus={Platform.isTV && digit === '1'} />
					))}
				</View>
			))}
			<View className="flex-row gap-7">
				<View style={{ width: size, height: size }} />
				<Key digit="0" onPress={() => onPress('0')} disabled={disabled} />
				{canDelete ? (
					<DeleteKey onPress={onDelete} disabled={disabled} />
				) : (
					<View style={{ width: size, height: size }} />
				)}
			</View>
		</View>
	)
}

function Key({ digit, onPress, disabled, preferredFocus }: { digit: string; onPress: () => void; disabled?: boolean; preferredFocus?: boolean }) {
	// TV: the key the remote is on fills with the theme colour, see-through
	const { focused, focusProps } = useTVFocus({})
	const tint = useFocusTint('99')
	return (
		<Pressable
			onPress={onPress}
			disabled={disabled}
			role="button"
			aria-label={digit}
			hasTVPreferredFocus={preferredFocus}
			className={cn(
				'items-center justify-center rounded-full bg-black/10 active:bg-black/30 web:hover:bg-black/15 dark:bg-white/15 dark:active:bg-white/40 dark:web:hover:bg-white/20',
			)}
			style={[{ width: size, height: size }, focused && { backgroundColor: tint }]}
			{...focusProps}
		>
			<Text style={{ fontSize: tv(24), lineHeight: tv(28) }}>{digit}</Text>
		</Pressable>
	)
}

/** "Delete", a text key: TV shows focus by colour like the text links (white turns accent), no ring. */
function DeleteKey({ onPress, disabled }: { onPress: () => void; disabled?: boolean }) {
	const { focused, focusProps } = useTVFocus({})
	return (
		<Pressable onPress={onPress} disabled={disabled} role="button" className="items-center justify-center active:opacity-50" style={{ width: size, height: size }} {...focusProps}>
			<Text size="sm" className={cn(focused && 'text-foreground-brand')}>
				Delete
			</Text>
		</Pressable>
	)
}
