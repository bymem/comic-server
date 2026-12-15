import { type ReactNode, useContext } from 'react'
import { View } from 'react-native'

import { Frosted } from '~/components/Frosted'
import { FocusOverlay, TVFocusedContext } from '~/components/ui/pressable'
import { useControlSize } from '~/lib/useDesktopLayout'

/**
 * The app's round glass button face: frosted, slightly darkened, with a thin edge.
 * Every round button uses it (back, Search, the avatar, options), so they all look the same.
 */
export function FrostedCircle({ size, children }: { size: number; children: ReactNode }) {
	const side = useControlSize(size)
	// TV: the face lights up while the remote is on its button
	const focused = useContext(TVFocusedContext)
	return (
		<Frosted raised className="items-center justify-center rounded-full border border-edge" style={{ width: side, height: side }}>
			{focused && <FocusOverlay className="rounded-full" />}
			{children}
		</Frosted>
	)
}
