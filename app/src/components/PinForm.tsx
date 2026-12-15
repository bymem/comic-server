import { useState } from 'react'

import { errorMessage } from '~/api/fetcher'
import { accountSetPin } from '~/api/generated'
import { type PinResult, PinPad } from '~/components/PinPad'
import { Text } from '~/components/ui'
import { Pressable } from '~/components/ui/pressable'

type Props = {
	onSaved: () => void
	onCancel: () => void
	cancelLabel?: string
}

/** A new 4-digit PIN on the keypad, then the same again; saves on its own when they match (one PIN for every device). */
export function PinForm({ onSaved, onCancel, cancelLabel = 'Cancel' }: Props) {
	const [first, setFirst] = useState<string>()
	const [message, setMessage] = useState<string>()

	const entered = async (pin: string): Promise<PinResult> => {
		setMessage(undefined)
		if (first == null) {
			setFirst(pin)
			return 'next'
		}
		if (pin !== first) {
			setFirst(undefined)
			setMessage("The PINs don't match. Try again.")
			return 'wrong'
		}
		try {
			await accountSetPin({ pin })
			onSaved()
			return 'done'
		} catch (e) {
			setFirst(undefined)
			setMessage(errorMessage(e))
			return 'wrong'
		}
	}

	return (
		<PinPad
			prompt={first == null ? 'Choose a 4-digit PIN' : 'Enter it again'}
			message={message}
			onComplete={entered}
			footer={
				<Pressable onPress={onCancel} role="button" className="min-h-10 justify-center px-2">
					<Text size="sm" className="font-semibold text-foreground-muted">
						{cancelLabel}
					</Text>
				</Pressable>
			}
		/>
	)
}
