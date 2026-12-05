import { Image } from 'expo-image'
import { BookOpen } from 'lucide-react-native'
import { View } from 'react-native'

import type { ThumbnailDto } from '~/api/generated'
import { Icon, Text } from '~/components/ui'
import { cn } from '~/lib/utils'

type Props = {
	thumbnail?: ThumbnailDto | null
	/** Shown on the placeholder when there's no cover, and read by screen readers. */
	title: string
	/** The large thumbnail (detail pages). */
	detail?: boolean
	/** 0–100: a reading-progress bar along the bottom (books being read). */
	progress?: number
	className?: string
}

/**
 * A book/series cover in a fixed 2:3 frame. The thumbhash fills the frame instantly; the image fades in.
 * Thumbnail URLs carry a version, so images are cached for good (spec 1.8).
 */
export function Cover({ thumbnail, title, detail, progress, className }: Props) {
	return (
		<View
			className={cn('squircle aspect-[2/3] w-full overflow-hidden rounded-lg bg-background-surface', className)}
			aria-label={title}
			role="img"
		>
			{thumbnail?.url ? (
				<Image
					source={{ uri: detail ? `${thumbnail.url}&size=Detail` : thumbnail.url }}
					placeholder={thumbnail.thumbhash ? { thumbhash: thumbnail.thumbhash } : undefined}
					contentFit="cover"
					transition={150}
					recyclingKey={thumbnail.url}
					style={{ width: '100%', height: '100%' }}
				/>
			) : (
				<View className="flex-1 items-center justify-center gap-2 p-2">
					<Icon as={BookOpen} size={24} className="text-foreground-muted" />
					<Text size="xs" className="text-center text-foreground-muted" numberOfLines={3}>
						{title}
					</Text>
				</View>
			)}
			{progress !== undefined && (
				<View className="absolute inset-x-0 bottom-0 h-1 bg-black/40">
					<View className="h-full bg-fill-brand" style={{ width: `${Math.max(3, progress)}%` }} />
				</View>
			)}
		</View>
	)
}

/** The progress bar value for a book: only while it is being read (not unread, not finished). */
export function readingPercentage(progress?: { percentage?: number; finished?: boolean } | null): number | undefined {
	return progress && !progress.finished ? (progress.percentage ?? 0) : undefined
}
