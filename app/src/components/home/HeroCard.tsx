import { LinearGradient } from 'expo-linear-gradient'
import { StyleSheet, View } from 'react-native'

import type { BookDto } from '~/api/generated'
import { Cover, readingPercentage } from '~/components/browse/Cover'
import { Text } from '~/components/ui'
import { Pressable } from '~/components/ui/pressable'
import { timeAgo } from '~/lib/format'
import { cn } from '~/lib/utils'

/** A big cover with the title, where you are and a progress bar over a dark fade at its bottom. */
export function HeroCard({
	book,
	width,
	active,
	compact,
	onPress,
	onTitlePress,
	onFocus,
}: {
	book: BookDto
	width: number
	active: boolean
	compact?: boolean
	onPress: () => void
	/** The title as a link of its own (to the book's page); without it the title is plain text. */
	onTitlePress?: () => void
	onFocus?: () => void
}) {
	const progress = readingPercentage(book.progress) ?? 0
	const where = book.kind === 'Epub' ? `${Math.round(progress)}% read` : `Page ${book.progress?.page ?? 1} of ${book.pageCount}`

	return (
		<Pressable
			onPress={onPress}
			onFocus={onFocus}
			// TV: the cover itself lights up while the remote is on it
			tvFocus="self"
			role="link"
			aria-label={`Continue ${book.title}`}
			style={{ width }}
			// The neighbours are dimmed, so the middle one reads as the current book
			className={cn('web:hover:opacity-95', !active && 'opacity-60')}
		>
			<Cover thumbnail={book.thumbnail} title={book.title ?? ''} detail />
			{/* Same corners as the cover under it (they scale with its width) */}
			{/* Only the title takes taps (box-none): the rest of the cover stays the cover's */}
			<View className="squircle absolute inset-0 justify-end overflow-hidden" style={{ borderRadius: Math.round(width * 0.12) }} pointerEvents="box-none">
				<LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.85)']} style={[StyleSheet.absoluteFill, { top: '45%' }]} pointerEvents="none" />
				{/* Compact (desktop): smaller text and padding for the smaller cover */}
				<View className={cn('gap-1.5', compact ? 'p-3' : 'p-4')} pointerEvents="box-none">
					<Text
						role={onTitlePress ? 'link' : undefined}
						onPress={onTitlePress}
						className={cn('self-start font-bold text-white', compact ? 'text-base' : 'text-xl', onTitlePress && 'web:hover:underline')}
						numberOfLines={2}
					>
						{book.title}
					</Text>
					<View className="flex-row justify-between gap-2" pointerEvents="none">
						<Text size="sm" className="text-white/80">
							{where}
						</Text>
						<Text size="sm" className="shrink text-white/80" numberOfLines={1}>
							{timeAgo(book.progress?.lastReadAt)}
						</Text>
					</View>
					<View className="h-1 overflow-hidden rounded-full bg-white/25" pointerEvents="none">
						<View className="h-full rounded-full bg-fill-brand" style={{ width: `${Math.max(3, progress)}%` }} />
					</View>
				</View>
			</View>
		</Pressable>
	)
}
