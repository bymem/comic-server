import { useState } from 'react'

import { Button, Text } from '~/components/ui'

/** Copy button; browsers only allow the clipboard on https (and localhost). */
export function CopyButton({ text, label }: { text: string; label: string }) {
	const [copied, setCopied] = useState(false)
	if (typeof navigator === 'undefined' || !navigator.clipboard) {
		return null
	}
	return (
		<Button
			variant="outline"
			size="sm"
			aria-label={label}
			onPress={() =>
				navigator.clipboard.writeText(text).then(() => {
					setCopied(true)
					setTimeout(() => setCopied(false), 1500)
				})
			}
		>
			<Text>{copied ? 'Copied' : 'Copy'}</Text>
		</Button>
	)
}
