import { BookOpen } from 'lucide-react-native'
import { type ReactNode, useState } from 'react'
import { View, useWindowDimensions } from 'react-native'

import { router } from 'expo-router'

import { SmartListField, type ThumbnailDto } from '~/api/generated'
import { Cover } from '~/components/browse/Cover'
import { MarkToggle } from '~/components/browse/MarkButtons'
import { FrostedPill } from '~/components/FrostedPill'
import { Button, Icon, Text } from '~/components/ui'
import type { MarkTarget } from '~/hooks/useMarks'
import { useBrowseHref } from '~/lib/useBrowseHref'
import { useDesktopLayout } from '~/lib/useDesktopLayout'
import { cn } from '~/lib/utils'
import { Pressable } from '~/components/ui/pressable'

/**
 * The top of a book or series page, over the page's blurred cover (PageCover): the header, then the title
 * centred right under it, then the page's lines and genre pills (children).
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
	const { width } = useWindowDimensions()
	const desktop = useDesktopLayout()

	if (desktop) {
		return (
			<View className="gap-4">
				{header}
				<View className="flex-row items-start gap-6">
					{card && (
						<View style={{ width: 140 }}>
							<Cover thumbnail={card.thumbnail} title={title} detail progress={card.progress} />
						</View>
					)}
					{/* A readable column: long summaries and the detail grid don't stretch across a wide screen */}
					<View className="flex-1 gap-3" style={{ maxWidth: 720 }}>
						<View className="gap-1">
							<Text className="text-lg font-extrabold desktop:text-lg">{title}</Text>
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
			<View className="gap-5">
				{header}
				{card && (
					<View className="self-center" style={{ width: Math.min(Math.round(width * 0.5), 240) }}>
						<Cover thumbnail={card.thumbnail} title={title} detail progress={card.progress} />
					</View>
				)}
				{card && belowCard}
				{/* Without a card (a series): some air between the header and the title, like the tab pages' large titles */}
				<View className={cn('items-center gap-2', !card && 'pt-12')}>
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
	const href = useBrowseHref()
	if (!genres?.length) {
		return null
	}
	return (
		<View className={cn('flex-row flex-wrap gap-2 pt-1', !desktop && 'justify-center')}>
			{genres.slice(0, maxGenres).map((genre) => (
				// Opens the books in this genre
				<Pressable key={genre} onPress={() => router.push(href.name(SmartListField.Genres, genre))} role="link" className="max-w-full web:hover:opacity-80">
					<FrostedPill className="max-w-full px-3 py-1">
						<Text size="sm" numberOfLines={1}>
							{genre}
						</Text>
					</FrostedPill>
				</Pressable>
			))}
		</View>
	)
}

/** The heart, the big read pill and the bookmark: centred, on desktop at the start of the right column. */
export function DetailActions({ target, id, favorite, wantToRead, pill }: { target: MarkTarget; id: string; favorite?: boolean; wantToRead?: boolean; pill?: ReactNode }) {
	const desktop = useDesktopLayout()
	return (
		<View className={cn('flex-row items-center', desktop ? 'gap-2' : 'justify-center gap-6')}>
			{/* Desktop: the toolbar's button size */}
			<MarkToggle mark="favorite" target={target} id={id} on={favorite} size={desktop ? 40 : undefined} />
			{pill}
			<MarkToggle mark="wantToRead" target={target} id={id} on={wantToRead} size={desktop ? 40 : undefined} />
		</View>
	)
}

/** The big brand pill: "Continue #3", "Read again". */
export function ReadPill({ label, ariaLabel, onPress }: { label: string; ariaLabel?: string; onPress: () => void }) {
	const desktop = useDesktopLayout()
	return (
		<Button variant="brand" size="lg" onPress={onPress} aria-label={ariaLabel} className="h-14 min-w-40 shrink flex-row gap-2 desktop:h-8 desktop:min-w-24 desktop:px-4" style={{ maxWidth: 224 }}>
			<Icon as={BookOpen} size={desktop ? 15 : 20} className="text-foreground-on-fill" />
			<Text numberOfLines={1} className="shrink desktop:text-sm">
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
