import { useState } from 'react'
import { View } from 'react-native'

import { errorMessage } from '~/api/fetcher'
import { accountSetPin } from '~/api/generated'
import { Button, Input, Text } from '~/components/ui'

type Props = {
	onSaved: () => void
	onCancel: () => void
	cancelLabel?: string
}

/** New PIN twice, then saves it (one PIN for every device that remembers the user). */
export function PinForm({ onSaved, onCancel, cancelLabel = 'Cancel' }: Props) {
	const [pin, setPin] = useState('')
	const [repeat, setRepeat] = useState('')
	const [error, setError] = useState<string>()
	const [busy, setBusy] = useState(false)

	const digits = (text: string) => text.replace(/\D/g, '').slice(0, 6)
	const problem = pin && !/^\d{4,6}$/.test(pin) ? '4 to 6 digits.' : repeat && repeat !== pin ? "The PINs don't match." : undefined
	const ready = !problem && pin.length >= 4 && pin === repeat && !busy

	const save = async () => {
		if (!ready) {
			return
		}
		setBusy(true)
		try {
			await accountSetPin({ pin })
			onSaved()
		} catch (e) {
			setError(errorMessage(e))
		} finally {
			setBusy(false)
		}
	}

	return (
		<View className="gap-3">
			<Input label="New PIN" value={pin} onChangeText={(text) => setPin(digits(text))} secureTextEntry keyboardType="number-pad" inputMode="numeric" maxLength={6} />
			<Input
				label="PIN again"
				value={repeat}
				onChangeText={(text) => setRepeat(digits(text))}
				onSubmitEditing={save}
				secureTextEntry
				keyboardType="number-pad"
				inputMode="numeric"
				maxLength={6}
				errorMessage={problem}
			/>
			{error && <Text className="text-fill-danger">{error}</Text>}
			<View className="flex-row gap-2">
				<Button variant="brand" onPress={save} disabled={!ready}>
					<Text>Save PIN</Text>
				</Button>
				<Button variant="ghost" onPress={onCancel}>
					<Text>{cancelLabel}</Text>
				</Button>
			</View>
		</View>
	)
}
