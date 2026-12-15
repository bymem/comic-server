import { Image } from 'expo-image'
import { BookOpen } from 'lucide-react-native'
import { createContext, useContext, useState } from 'react'
import { View } from 'react-native'

import type { ThumbnailDto } from '~/api/generated'
import { FrostedPill } from '~/components/FrostedPill'
import { FocusOverlay, TVFocusedContext } from '~/components/ui/pressable'
import { Icon, Text } from '~/components/ui'
import { cn } from '~/lib/utils'
import { imageSource } from '~/lib/server'
import { tv } from '~/lib/tvScale'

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
	/** The cover's own shape (from the thumbnail's size) instead of the 2:3 frame, e.g. the covers on a library card. */
	natural?: boolean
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
export function Cover({ thumbnail, title, detail, progress, badge, natural, className }: Props) {
	const hovered = useContext(CoverHoverContext)
	// TV: a light layer over the cover while the remote is on its card
	const focused = useContext(TVFocusedContext)
	const [width, setWidth] = useState(0)
	// Corners scale with the cover: ~20 px on a grid cover, ~5 px on a list-row thumbnail
	const radius = width ? Math.round(width * 0.12) : 12
	const aspectRatio = natural && thumbnail?.width && thumbnail?.height ? thumbnail.width / thumbnail.height : 2 / 3
	return (
		<View
			className={cn('squircle w-full', className)}
			style={[shadow, { aspectRatio, borderRadius: radius }]}
			onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
		>
			<View
				// No outline: just the image with round corners (hover draws a brand-coloured one on top)
				className="squircle flex-1 overflow-hidden bg-background-surface"
				style={{ borderRadius: radius }}
				aria-label={title}
				role="img"
			>
				{thumbnail?.url ? (
					<Image
						source={imageSource(detail ? `${thumbnail.url}&size=Detail` : thumbnail.url!)}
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
					<FrostedPill className="absolute left-2 top-2">
						<Text className="font-semibold text-foreground" style={{ fontSize: tv(11), lineHeight: tv(16) }}>
							{badge}
						</Text>
					</FrostedPill>
				)}
				{progress !== undefined && (
					<View className="absolute inset-x-0 bottom-0 h-1 bg-black/40">
						<View className="h-full bg-fill-brand" style={{ width: `${Math.max(3, progress)}%` }} />
					</View>
				)}
				{focused && <FocusOverlay />}
				{hovered && <View className="squircle absolute inset-0 border border-edge-brand" style={{ borderRadius: radius }} pointerEvents="none" />}
			</View>
		</View>
	)
}

/** The progress bar value for a book: only while it is being read (not unread, not finished). */
export function readingPercentage(progress?: { percentage?: number; finished?: boolean } | null): number | undefined {
	return progress && !progress.finished ? (progress.percentage ?? 0) : undefined
}
