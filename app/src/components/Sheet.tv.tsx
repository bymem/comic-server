import { X } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { Modal, View } from 'react-native'

import { Frosted } from '~/components/Frosted'
import { Button, Icon, Text } from '~/components/ui'
import { Pressable } from '~/components/ui/pressable'
import { tvScale } from '~/lib/tvScale'

type Props = {
	title: string
	onClose: () => void
	/** A text button top right that also closes, e.g. "Save"; without it a round ✕ closes. */
	doneLabel?: string
	/**
	 * Docked to the bottom edge, full width, for panels over a reader: no heading or ✕, just a grab bar
	 * (tapping outside closes; the title is for screen readers), so the page above stays the focus.
	 */
	docked?: boolean
	children: ReactNode
}

/**
 * TV (Sheet.tsx elsewhere): a frosted glass card in the middle of the screen; Menu closes it. The dimmed area
 * and the card itself take no focus, only the controls inside.
 */
export function Sheet({ title, onClose, doneLabel, docked = false, children }: Props) {
	if (docked) {
		return (
			<Modal transparent animationType="fade" onRequestClose={onClose}>
				{/* No bottom edge to dock to across a room: the reader's panels sit in the middle too, without a grab bar */}
				<Pressable className="flex-1 items-center justify-center bg-black/30" onPress={onClose} aria-label="Close" focusable={false}>
					<Pressable onPress={() => {}} className="max-h-[75%] w-full tablet:max-w-xl" role="dialog" aria-label={title} focusable={false}>
						<Frosted
							glass
							opacity={0.5}
							className="shrink gap-5 rounded-[32px] border border-edge px-5 pt-6 tablet:px-6 desktop:px-5"
							style={{ paddingBottom: 24 * tvScale }}
						>
							{children}
						</Frosted>
					</Pressable>
				</Pressable>
			</Modal>
		)
	}
	return (
		<Modal transparent animationType="fade" onRequestClose={onClose}>
			<Pressable
				className="flex-1 justify-end bg-black/40 px-5 tablet:items-center tablet:justify-center"
				// Dimmed like the login sheet: the clear glass shows what's behind, so it shouldn't compete
				style={{ paddingBottom: 20 }}
				onPress={onClose}
				aria-label="Close"
				focusable={false}
			>
				<Pressable
					// Taps inside the sheet don't close it
					onPress={() => {}}
					focusable={false}
					className="max-h-[85%] w-full tablet:max-w-md"
					role="dialog"
					aria-label={title}
				>
					{/* A little thicker than the login sheet's glass: pages behind are busier than the collage */}
					<Frosted glass opacity={0.5} className="shrink gap-5 rounded-[32px] border border-edge p-5 tablet:p-6 desktop:p-5">
						<View className="flex-row items-center justify-between gap-3">
							<Text className="shrink text-2xl font-extrabold" numberOfLines={1}>
								{title}
							</Text>
							{doneLabel ? (
								<Button variant="ghost" size="sm" onPress={onClose}>
									<Text className="font-semibold text-foreground-brand">{doneLabel}</Text>
								</Button>
							) : (
								// The round glass button's look without its own blur: a blur inside the sheet's blur shows square corners in Chromium
								<Pressable
									onPress={onClose}
									role="button"
									aria-label="Close"
									className="h-10 w-10 items-center justify-center rounded-full border border-edge bg-black/5 web:hover:opacity-80 dark:bg-white/10"
								>
									<Icon as={X} size={18} className="text-foreground" />
								</Pressable>
							)}
						</View>
						{children}
					</Frosted>
				</Pressable>
			</Pressable>
		</Modal>
	)
}
