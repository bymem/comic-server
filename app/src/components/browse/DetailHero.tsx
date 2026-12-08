import { BookOpen } from 'lucide-react-native'
import { type ReactNode, useState } from 'react'
import { Pressable, View, useWindowDimensions } from 'react-native'

import type { ThumbnailDto } from '~/api/generated'
import { Cover } from '~/components/browse/Cover'
import { MarkToggle } from '~/components/browse/MarkButtons'
import { OptionsMenu } from '~/components/browse/SortMenu'
import { FrostedPill } from '~/components/FrostedPill'
import { Button, Icon, Text } from '~/components/ui'
import type { MarkTarget } from '~/hooks/useMarks'

/**
 * The top of a book or series page: the cover as a centred card with the read pill over its foot,
 * the title centred under it, then the page's own lines (children). The page's cover lies behind it all.
 */
export function DetailHero({ thumbnail, title, progress, pill, children }: { thumbnail?: ThumbnailDto | null; title: string; progress?: number; pill?: ReactNode; children?: ReactNode }) {
	const { width } = useWindowDimensions()
	const coverWidth = Math.min(Math.round(width * 0.6), 280)
	return (
		<View className="items-center gap-3">
			<View style={{ width: coverWidth }}>
				<Cover thumbnail={thumbnail} title={title} detail progress={progress} />
			</View>
			{/* Half over the cover's foot */}
			{pill && <View style={{ marginTop: -40, zIndex: 1 }}>{pill}</View>}
			<Text className="pt-2 text-center text-3xl font-extrabold tablet:text-4xl">{title}</Text>
			{children}
		</View>
	)
}

/** The big brand pill: "Continue · Page 12 of 40". The detail is a softer second part, like a price beside a label. */
export function ReadPill({ label, detail, ariaLabel, onPress }: { label: string; detail?: string; ariaLabel?: string; onPress: () => void }) {
	return (
		<Button variant="brand" size="lg" onPress={onPress} aria-label={ariaLabel} className="h-14 min-w-44 flex-row gap-2 rounded-full px-6 shadow-lg" style={{ maxWidth: 320 }}>
			<Icon as={BookOpen} size={20} className="text-foreground-on-fill" />
			<Text numberOfLines={1} className="shrink">
				{label}
			</Text>
			{!!detail && (
				<Text numberOfLines={1} className="shrink font-normal opacity-75">
					{detail}
				</Text>
			)}
		</Button>
	)
}

/** A small brand-coloured line under the title ("Comics · 12 books", "By Alan Moore"). */
export function DetailLine({ children }: { children: ReactNode }) {
	return <Text className="text-center text-foreground-brand">{children}</Text>
}

/** Genre pills under the title: the first few (the server sends the most common first). */
const maxGenres = 3

export function GenrePills({ genres }: { genres?: string[] | null }) {
	if (!genres?.length) {
		return null
	}
	return (
		<View className="flex-row flex-wrap justify-center gap-2 pt-1">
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

/** The summary: four lines, "More" for the rest. */
export function Summary({ text }: { text?: string | null }) {
	const [open, setOpen] = useState(false)
	if (!text) {
		return null
	}
	// Short summaries fit in four lines: no link then
	const long = text.length > 240
	return (
		<View className="items-center gap-1 self-stretch">
			<Text className="self-stretch leading-relaxed text-foreground-muted" numberOfLines={open || !long ? undefined : 4}>
				{text}
			</Text>
			{long && (
				<Pressable onPress={() => setOpen(!open)} role="button" aria-expanded={open} className="px-3 py-1">
					<Text className="font-semibold text-foreground-brand underline">{open ? 'Less' : 'More'}</Text>
				</Pressable>
			)}
		</View>
	)
}

/** The header's right side: heart, bookmark and the Options menu (the page's actions). */
export function DetailActions({ target, id, favorite, wantToRead, children }: { target: MarkTarget; id: string; favorite?: boolean; wantToRead?: boolean; children: ReactNode }) {
	return (
		<View className="flex-row items-center gap-2">
			<MarkToggle mark="favorite" target={target} id={id} on={favorite} />
			<MarkToggle mark="wantToRead" target={target} id={id} on={wantToRead} />
			<OptionsMenu>{children}</OptionsMenu>
		</View>
	)
}
