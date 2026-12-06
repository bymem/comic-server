import { useState } from 'react'
import { View } from 'react-native'

import { errorMessage } from '~/api/fetcher'
import { accountSetPin } from '~/api/generated'
import { PinBoxes } from '~/components/PinBoxes'
import { Button, Text } from '~/components/ui'

type Props = {
	onSaved: () => void
	onCancel: () => void
	cancelLabel?: string
}

/** A new 4-digit PIN, then the same again; saves on its own when they match (one PIN for every device). */
export function PinForm({ onSaved, onCancel, cancelLabel = 'Cancel' }: Props) {
	const [first, setFirst] = useState('')
	const [repeat, setRepeat] = useState('')
	const [confirming, setConfirming] = useState(false)
	const [error, setError] = useState<string>()
	const [shake, setShake] = useState(0)
	const [busy, setBusy] = useState(false)

	const startOver = (message: string) => {
		setFirst('')
		setRepeat('')
		setConfirming(false)
		setError(message)
		setShake((count) => count + 1)
	}

	const save = async (pin: string) => {
		if (pin !== first) {
			startOver("The PINs don't match. Try again.")
			return
		}
		setBusy(true)
		try {
			await accountSetPin({ pin })
			onSaved()
		} catch (e) {
			startOver(errorMessage(e))
		} finally {
			setBusy(false)
		}
	}

	return (
		<View className="gap-3">
			<Text className="text-center font-medium text-foreground-muted">{confirming ? 'Enter it again' : 'Choose a 4-digit PIN'}</Text>
			{confirming ? (
				<PinBoxes key="repeat" label="PIN again" value={repeat} onChange={setRepeat} onComplete={save} autoFocus disabled={busy} />
			) : (
				<PinBoxes
					key="first"
					label="New PIN"
					value={first}
					onChange={(pin) => {
						setFirst(pin)
						setError(undefined)
					}}
					onComplete={() => setConfirming(true)}
					shake={shake}
					autoFocus
				/>
			)}
			{error && <Text className="text-center text-fill-danger">{error}</Text>}
			<Button variant="ghost" onPress={onCancel}>
				<Text>{cancelLabel}</Text>
			</Button>
		</View>
	)
}
