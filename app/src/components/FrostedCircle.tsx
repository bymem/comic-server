import type { ReactNode } from 'react'

import { Frosted } from '~/components/Frosted'

/**
 * The app's round glass button face: frosted, slightly darkened, with a thin edge.
 * Every round button uses it (back, Search, the avatar, options), so they all look the same.
 */
export function FrostedCircle({ size, children }: { size: number; children: ReactNode }) {
	return (
		<Frosted raised className="items-center justify-center rounded-full border border-edge" style={{ width: size, height: size }}>
			{children}
		</Frosted>
	)
}
