import * as Slot from '@rn-primitives/slot'
import type { SlottableTextProps, TextRef } from '@rn-primitives/types'
import { cva, VariantProps } from 'class-variance-authority'
import * as React from 'react'
import { Text as RNText } from 'react-native'

import { cn } from '~/lib/utils'

const TextClassContext = React.createContext<string | undefined>(undefined)

const textVariants = cva('font-sans text-foreground', {
	variants: {
		size: {
			// TODO: These sizes need to be updated. I'm constantly battling them, I think I lean
			// towards larger for mobile
			xs: 'text-xs tablet:text-sm',
			sm: 'text-sm tablet:text-base',
			default: 'text-base tablet:text-lg',
			lg: 'text-lg tablet:text-xl',
			xl: 'text-xl tablet:text-2xl',
			'2xl': 'text-2xl tablet:text-3xl',
		},
	},
	defaultVariants: {
		size: 'default',
	},
})

type TextProps = SlottableTextProps & VariantProps<typeof textVariants>

// Each size's phone class, and its desktop size: a step smaller, as dense as desktop apps (written out in full so Tailwind generates them)
const phoneSize = { xs: 'text-xs', sm: 'text-sm', default: 'text-base', lg: 'text-lg', xl: 'text-xl', '2xl': 'text-2xl' } as const
const desktopSize: Record<string, string> = {
	'text-xs': 'desktop:text-xs',
	'text-sm': 'desktop:text-[12px]',
	'text-base': 'desktop:text-sm',
	'text-lg': 'desktop:text-[14px]',
	'text-xl': 'desktop:text-base',
	'text-2xl': 'desktop:text-lg',
	'text-3xl': 'desktop:text-xl',
	'text-4xl': 'desktop:text-2xl',
}

/**
 * Desktop reads a step below the phone size (and without the tablet step-up), for a size given in className too.
 * A className (or a parent's text class) with its own desktop: size keeps it.
 */
function desktopClass(size: TextProps['size'], className?: string, contextClass?: string) {
	// The text's own className wins over a parent's (a button's label size)
	const classes = `${contextClass ?? ''} ${className ?? ''}`
	if (classes.includes('desktop:text-')) {
		return undefined
	}
	const own = [...classes.matchAll(/(?:^|\s)(text-(?:xs|sm|base|lg|xl|[234]xl))(?=\s|$)/g)].pop()?.[1]
	return desktopSize[own ?? phoneSize[size ?? 'default']]
}

const Text = React.forwardRef<TextRef, TextProps>(
	({ className, asChild = false, size, ...props }, ref) => {
		const textClass = React.useContext(TextClassContext)
		const Component = asChild ? Slot.Text : RNText
		return (
			<Component
				className={cn('text-foreground', textVariants({ size, className }), textClass, className, desktopClass(size, className, textClass))}
				ref={ref}
				{...props}
			/>
		)
	},
)
Text.displayName = 'Text'

export { Text, TextClassContext }
