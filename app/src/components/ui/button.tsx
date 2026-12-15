import { cva, type VariantProps } from 'class-variance-authority'
import * as React from 'react'
import { ActivityIndicator, Pressable } from 'react-native'

import { TextClassContext } from '~/components/ui/text'
import { useFocusTint } from '~/components/ui/pressable'
import { useTVFocus } from '~/lib/tvFocus'
import { cn } from '~/lib/utils'

// Pill-shaped by default (the app's look), small rounded corners on desktop; `roundness` gives squarer corners where a pill doesn't fit
const buttonVariants = cva('group flex items-center justify-center', {
	variants: {
		variant: {
			brand: 'bg-fill-brand active:opacity-90',
			default: 'bg-background-surface active:opacity-80',
			destructive: 'border border-edge bg-black/5 dark:bg-white/10 active:opacity-80',
			outline: 'bg-background-surface active:opacity-80 web:hover:bg-background-surface-hover',
			success: 'bg-fill-success-secondary active:opacity-90',
			secondary: 'bg-background-inverse',
			ghost: 'active:bg-accent',
		},
		size: {
			// Desktop: a size down, as dense as desktop apps
			default: 'h-11 px-5 py-2 native:h-12 native:px-5 native:py-3 tablet:h-12 desktop:h-8 desktop:px-3',
			sm: 'h-9 px-3.5 desktop:h-7 desktop:px-2.5',
			md: 'h-10 px-4 desktop:h-8 desktop:px-3',
			lg: 'h-12 px-8 native:h-14 desktop:h-9 desktop:px-5',
			icon: 'h-10 w-10',
		},
		roundness: {
			default: 'rounded-full desktop:squircle desktop:rounded-md',
			square: 'squircle rounded-lg',
			lg: 'rounded-xl',
			xl: 'rounded-2xl',
			full: 'rounded-full',
		},
	},
	defaultVariants: {
		variant: 'default',
		size: 'default',
		roundness: 'default',
	},
})

const buttonTextVariants = cva('text-base font-medium text-foreground desktop:text-sm', {
	variants: {
		variant: {
			brand: 'font-semibold text-foreground-on-fill',
			default: 'text-foreground',
			destructive: 'text-fill-danger',
			outline: '',
			secondary: 'text-foreground-on-inverse',
			ghost: 'text-foreground',
			success: 'text-fill-success',
		},
		size: {
			default: '',
			sm: '',
			md: '',
			lg: 'text-lg desktop:text-sm',
			icon: '',
		},
	},
	defaultVariants: {
		variant: 'default',
		size: 'default',
	},
})

type ButtonProps = React.ComponentPropsWithoutRef<typeof Pressable> &
	VariantProps<typeof buttonVariants>

const Button = React.forwardRef<React.ElementRef<typeof Pressable>, ButtonProps>(
	({ className, variant, size, roundness, style, onFocus, onBlur, ...props }, ref) => {
		// TV: brighter and a little larger while the remote is on it
		const { focused, focusProps, focusStyle } = useTVFocus({ onFocus, onBlur })
		// TV: a focused button fills with the theme colour (the brand button with its own darker shade)
		const tint = useFocusTint()
		const focusLook = focused ? [focusStyle, variant === 'brand' ? undefined : { backgroundColor: tint }] : focusStyle
		return (
			<TextClassContext.Provider
				value={cn(
					props.disabled && 'web:pointer-events-none',
					buttonTextVariants({
						variant,
						size,
					}),
				)}
			>
				<Pressable
					className={cn(
						props.disabled && 'web:pointer-events-none opacity-50',
						buttonVariants({ variant, size, roundness, className }),
						focused && variant === 'brand' && 'bg-fill-brand-hover',
					)}
					ref={ref}
					role="button"
					style={focusLook && typeof style !== 'function' ? [style, focusLook] : style}
					onFocus={onFocus}
					onBlur={onBlur}
					{...focusProps}
					{...props}
				/>
			</TextClassContext.Provider>
		)
	},
)
Button.displayName = 'Button'

type RefreshButtonProps = {
	isRefreshing: boolean
} & ButtonProps

const RefreshButton = React.forwardRef<React.ElementRef<typeof Pressable>, RefreshButtonProps>(
	({ isRefreshing, children, ...props }, ref) => {
		return (
			<Button ref={ref} variant="brand" {...props}>
				{(args) => (
					<>
						{typeof children === 'function' ? children(args) : children}
						{isRefreshing && (
							<ActivityIndicator
								size="small"
								color="currentColor"
								style={{
									position: 'absolute',
									right: 10,
								}}
							/>
						)}
					</>
				)}
			</Button>
		)
	},
)
RefreshButton.displayName = 'RefreshButton'

export { Button, buttonTextVariants, buttonVariants, RefreshButton }
export type { ButtonProps }
