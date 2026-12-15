import { X } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { Modal, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { Frosted } from '~/components/Frosted'
import { Button, Icon, Text } from '~/components/ui'
import { Pressable } from '~/components/ui/pressable'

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
 * A frosted glass sheet floating above the bottom edge on the phone (like the tab bar), a centred
 * dialog on wider screens. Tapping outside closes it. Its padding matches the page's, so plain
 * ListGroups line up inside it as on a page. (TV: Sheet.tv.tsx.)
 */
export function Sheet({ title, onClose, doneLabel, docked = false, children }: Props) {
	const insets = useSafeAreaInsets()
	if (docked) {
		return (
			<Modal transparent animationType="fade" onRequestClose={onClose}>
				<Pressable className="flex-1 items-center justify-end bg-black/30" onPress={onClose} aria-label="Close">
					<Pressable onPress={() => {}} className="max-h-[75%] w-full tablet:max-w-xl" role="dialog" aria-label={title}>
						<Frosted
							glass
							opacity={0.5}
							className="shrink gap-5 rounded-t-[32px] border-x border-t border-edge px-5 pt-2.5 tablet:px-6 desktop:px-5"
							style={{ paddingBottom: Math.max(insets.bottom, 20) }}
						>
							<View className="mx-auto h-1 w-10 rounded-full bg-foreground-muted opacity-50" />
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
				style={{ paddingBottom: Math.max(insets.bottom, 20) }}
				onPress={onClose}
				aria-label="Close"
			>
				<Pressable
					// Taps inside the sheet don't close it
					onPress={() => {}}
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
