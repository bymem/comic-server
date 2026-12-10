import { BookOpen } from 'lucide-react-native'
import { type ReactNode, useState } from 'react'
import { Pressable, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import type { ThumbnailDto } from '~/api/generated'
import { Cover } from '~/components/browse/Cover'
import { MarkToggle } from '~/components/browse/MarkButtons'
import { FrostedPill } from '~/components/FrostedPill'
import { useHeroHeight } from '~/components/PageChrome'
import { Button, Icon, Text } from '~/components/ui'
import type { MarkTarget } from '~/hooks/useMarks'
import { useDesktopLayout } from '~/lib/useDesktopLayout'
import { useGrid } from '~/lib/useGrid'
import { cn } from '~/lib/utils'

/** The page header and the gap under it, when the page frame draws the header itself (Screen). */
const frameHeader = 44 + 24

/**
 * The top of a book or series page: open, so the page's cover shows through (PageCover), with the header
 * at the top and the title centred at its foot, then the page's lines and genre pills (children).
 * Pass `header` when the page draws its own (a grid page); without it the frame's header sits above.
 * With `card` the whole cover is shown as a centred card above the title instead (a book), and `belowCard`
 * (its buttons) right under it, so they stay in place however long the title is. `more` (summary, details)
 * follows below.
 *
 * Desktop: side by side instead, the card on the left and the title, buttons and `more` in a column on the right.
 */
export function DetailTop({
	header,
	title,
	card,
	belowCard,
	more,
	children,
}: {
	header?: ReactNode
	title: string
	card?: { thumbnail?: ThumbnailDto | null; progress?: number }
	belowCard?: ReactNode
	more?: ReactNode
	children?: ReactNode
}) {
	const insets = useSafeAreaInsets()
	const { padding } = useGrid()
	const { width } = useWindowDimensions()
	const desktop = useDesktopLayout()
	// Down to the foot of the cover's clear part, from where the page's content starts
	const height = useHeroHeight() - insets.top - padding - (header ? 0 : frameHeader)

	if (desktop) {
		return (
			<View className="gap-5">
				{header}
				<View className="flex-row items-start gap-8">
					{card && (
						<View style={{ width: 200 }}>
							<Cover thumbnail={card.thumbnail} title={title} detail progress={card.progress} />
						</View>
					)}
					{/* A readable column: long summaries and the detail grid don't stretch across a wide screen */}
					<View className="flex-1 gap-5" style={{ maxWidth: 720 }}>
						<View className="gap-2">
							<Text className="text-xl font-extrabold desktop:text-xl">{title}</Text>
							{children}
						</View>
						{belowCard}
						{more}
					</View>
				</View>
			</View>
		)
	}

	return (
		<>
			<View className="justify-between gap-5" style={{ minHeight: card ? undefined : height }}>
				{header ?? (card ? null : <View />)}
				{card && (
					<View className="self-center" style={{ width: Math.min(Math.round(width * 0.5), 240) }}>
						<Cover thumbnail={card.thumbnail} title={title} detail progress={card.progress} />
					</View>
				)}
				{card && belowCard}
				<View className="items-center gap-2">
					<Text className="text-center text-3xl font-extrabold tablet:text-4xl">{title}</Text>
					{children}
				</View>
			</View>
			{more}
		</>
	)
}

/** A small grey line under the title ("comics · 3 books", "By Alan Moore"); at most two lines. */
export function DetailLine({ children }: { children: ReactNode }) {
	const desktop = useDesktopLayout()
	return (
		<Text className={cn('text-foreground-muted', !desktop && 'text-center')} numberOfLines={2}>
			{children}
		</Text>
	)
}

/** Genre pills under the title: the first few (the server sends the most common first). */
const maxGenres = 3

export function GenrePills({ genres }: { genres?: string[] | null }) {
	const desktop = useDesktopLayout()
	if (!genres?.length) {
		return null
	}
	return (
		<View className={cn('flex-row flex-wrap gap-2 pt-1', !desktop && 'justify-center')}>
			{genres.slice(0, maxGenres).map((genre) => (
				<FrostedPill key={genre} className="max-w-full px-3 py-1">
					<Text size="sm" numberOfLines={1}>
						{genre}
					</Text>
				</FrostedPill>
			))}
		</View>
	)
}

/** The heart, the big read pill and the bookmark: centred, on desktop at the start of the right column. */
export function DetailActions({ target, id, favorite, wantToRead, pill }: { target: MarkTarget; id: string; favorite?: boolean; wantToRead?: boolean; pill?: ReactNode }) {
	const desktop = useDesktopLayout()
	return (
		<View className={cn('flex-row items-center', desktop ? 'gap-4' : 'justify-center gap-6')}>
			<MarkToggle mark="favorite" target={target} id={id} on={favorite} />
			{pill}
			<MarkToggle mark="wantToRead" target={target} id={id} on={wantToRead} />
		</View>
	)
}

/** The big brand pill: "Continue #3", "Read again". */
export function ReadPill({ label, ariaLabel, onPress }: { label: string; ariaLabel?: string; onPress: () => void }) {
	const desktop = useDesktopLayout()
	return (
		<Button variant="brand" size="lg" onPress={onPress} aria-label={ariaLabel} className="h-14 min-w-40 shrink flex-row gap-2 desktop:h-11 desktop:min-w-32" style={{ maxWidth: 224 }}>
			<Icon as={BookOpen} size={desktop ? 17 : 20} className="text-foreground-on-fill" />
			<Text numberOfLines={1} className="shrink">
				{label}
			</Text>
		</Button>
	)
}

/** The summary: three lines, tap for all of it. */
export function Summary({ text }: { text?: string | null }) {
	const [open, setOpen] = useState(false)
	if (!text) {
		return null
	}
	return (
		<Pressable onPress={() => setOpen(!open)} role="button" aria-label={open ? 'Show less' : 'Show the whole summary'} aria-expanded={open}>
			<Text className="leading-relaxed text-foreground-muted" numberOfLines={open ? undefined : 3}>
				{text}
			</Text>
		</Pressable>
	)
}
