import type { ReactNode } from 'react'

import { Frosted } from '~/components/Frosted'
import { cn } from '~/lib/utils'

/** A small frosted label laid over an image: a cover's issue number, a series' tags on its cover. */
export function FrostedPill({ children, className }: { children: ReactNode; className?: string }) {
	return (
		<Frosted raised intensity={30} opacity={0.5} className={cn('rounded-full px-2 py-0.5', className)}>
			{children}
		</Frosted>
	)
}
