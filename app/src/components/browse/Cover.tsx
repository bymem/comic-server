import { Image } from 'expo-image'
import { BookOpen } from 'lucide-react-native'
import { createContext, useContext } from 'react'
import { View } from 'react-native'

import type { ThumbnailDto } from '~/api/generated'
import { Frosted } from '~/components/Frosted'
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
	/** A small label in the top-left corner, e.g. the issue number. */
	badge?: string | null
	/** A thumbnail in a list row (~40 px): small corners, as the big round ones would make it a pill. */
	small?: boolean
	className?: string
}

/** True while the pointer is over the card that holds a cover (web): the cover then gets a brand-coloured edge. */
export const CoverHoverContext = createContext(false)

// A soft drop shadow, so covers stand off the background (dark covers in dark mode especially)
const shadow = { boxShadow: '0 1px 3px rgba(0, 0, 0, 0.25), 0 4px 12px rgba(0, 0, 0, 0.12)' }

/**
 * A book/series cover in a fixed 2:3 frame, with rounded corners and a shadow. The thumbhash fills the frame instantly; the image fades in.
 * Thumbnail URLs carry a version, so images are cached for good (spec 1.8).
 */
export function Cover({ thumbnail, title, detail, progress, badge, small, className }: Props) {
	const hovered = useContext(CoverHoverContext)
	const corners = small ? 'rounded-md' : 'rounded-[20px]'
	return (
		<View className={cn('squircle aspect-[2/3] w-full', corners, className)} style={shadow}>
			<View
				// No outline: just the image with round corners (hover draws a brand-coloured one on top)
				className={cn('squircle flex-1 overflow-hidden bg-background-surface', corners)}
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
				{!!badge && (
					<Frosted intensity={30} opacity={0.5} className="absolute left-2 top-2 rounded-full px-2 py-0.5">
						<Text className="font-semibold text-foreground" style={{ fontSize: 11, lineHeight: 16 }}>
							{badge}
						</Text>
					</Frosted>
				)}
				{progress !== undefined && (
					<View className="absolute inset-x-0 bottom-0 h-1 bg-black/40">
						<View className="h-full bg-fill-brand" style={{ width: `${Math.max(3, progress)}%` }} />
					</View>
				)}
				{hovered && <View className={cn('squircle absolute inset-0 border border-edge-brand', corners)} pointerEvents="none" />}
			</View>
		</View>
	)
}

/** The progress bar value for a book: only while it is being read (not unread, not finished). */
export function readingPercentage(progress?: { percentage?: number; finished?: boolean } | null): number | undefined {
	return progress && !progress.finished ? (progress.percentage ?? 0) : undefined
}
