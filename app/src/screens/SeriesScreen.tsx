import { useQueryClient } from '@tanstack/react-query'
import { Image } from 'expo-image'
import { LinearGradient } from 'expo-linear-gradient'
import { router, useLocalSearchParams } from 'expo-router'
import { BookOpen, CircleCheck, Info, RotateCcw } from 'lucide-react-native'
import { type ReactNode, useState } from 'react'
import { StyleSheet, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { errorMessage } from '~/api/fetcher'
import { BookSort, type SeriesDetailDto, seriesMarkRead, seriesMarkUnread, useBooksListInfinite, useSeriesGet } from '~/api/generated'
import { BookCard } from '~/components/browse/Cards'
import { Cover } from '~/components/browse/Cover'
import { CoverGrid } from '~/components/browse/CoverGrid'
import { MarkButtons } from '~/components/browse/MarkButtons'
import { SelectButtons, SelectionProvider, useSelection } from '~/components/browse/Selection'
import { EditableTags } from '~/components/browse/Tags'
import { FrostedPill } from '~/components/FrostedPill'
import { usePageBackground } from '~/components/PageChrome'
import { RoundButton } from '~/components/RoundButton'
import { ScreenHeader } from '~/components/Screen'
import { Sheet } from '~/components/Sheet'
import { Button, Icon, Text } from '~/components/ui'
import { confirm } from '~/lib/confirm'
import { count } from '~/lib/format'
import { useBrowseHref } from '~/lib/useBrowseHref'
import { useDesktopLayout } from '~/lib/useDesktopLayout'
import { useGrid } from '~/lib/useGrid'

/** A series: its cover and details, then its books in reading order. Phones: the cover fills the top of the page. */
export default function SeriesScreen() {
	const { id } = useLocalSearchParams<{ id: string }>()
	const series = useSeriesGet(id)
	const books = useBooksListInfinite(
		{ seriesId: id, sort: BookSort.Number, limit: 60 },
		{ query: { initialPageParam: undefined, getNextPageParam: (page) => page.nextCursor ?? undefined } },
	)
	const items = books.data?.pages.flatMap((page) => page.items ?? []) ?? []
	const data = series.data
	const href = useBrowseHref()
	const selection = useSelection()
	const desktop = useDesktopLayout()
	const { width } = useWindowDimensions()
	const phone = !desktop && width < 640
	const header = (
		<ScreenHeader title="" compactTitle={data?.name ?? ''} backTo={href.root} actions={<SelectButtons selection={selection} allIds={items.map((book) => book.id!)} />} />
	)

	return (
		<View className="flex-1">
			<SelectionProvider value={selection.value}>
				<CoverGrid
					backdrop={phone ? undefined : data?.cover?.url}
					items={items}
					keyOf={(book) => book.id!}
					renderItem={(book) => <BookCard book={book} />}
					header={
						<View className="gap-5 pb-2">
							{phone ? (
								<SeriesHero series={data} header={header} />
							) : (
								<>
									{header}
									{data && (
										<View className="flex-row gap-4">
											<View className="w-28 tablet:w-40">
												<Cover thumbnail={data.cover} title={data.name ?? ''} detail />
											</View>
											<View className="flex-1 justify-end gap-2">
												<SeriesTitle series={data} />
											</View>
										</View>
									)}
								</>
							)}
							{series.isError && <Text className="text-fill-danger">This series isn't available.</Text>}
							{data && <SeriesActions series={data} />}
							{items.length > 0 && <Text className="text-2xl font-extrabold">Books</Text>}
						</View>
					}
					isLoading={books.isLoading}
					hasNextPage={books.hasNextPage}
					isFetchingNextPage={books.isFetchingNextPage}
					fetchNextPage={books.fetchNextPage}
					refreshing={books.isRefetching && !books.isFetchingNextPage}
					onRefresh={() => {
						series.refetch()
						books.refetch()
					}}
				/>
			</SelectionProvider>
			{selection.bar}
		</View>
	)
}

/** Phones: the cover edge to edge at the top, fading into the page, with the header buttons on it and the title over its foot. */
function SeriesHero({ series, header }: { series?: SeriesDetailDto; header: ReactNode }) {
	const insets = useSafeAreaInsets()
	const { width } = useWindowDimensions()
	const { padding, gap } = useGrid()
	const background = usePageBackground()
	const height = Math.min(Math.round(width * 1.2), 520)
	// Out of the grid's padding, to the screen's edges and top (the grid header sits inside them)
	const top = insets.top + padding - gap / 2

	return (
		<View style={{ height, marginHorizontal: -padding, marginTop: -top }}>
			{series?.cover?.url && (
				<Image
					source={{ uri: `${series.cover.url}&size=Detail` }}
					placeholder={series.cover.thumbhash ? { thumbhash: series.cover.thumbhash } : undefined}
					contentFit="cover"
					contentPosition="top"
					transition={200}
					style={StyleSheet.absoluteFill}
				/>
			)}
			<LinearGradient colors={[`${background}00`, `${background}b3`, background]} locations={[0.35, 0.7, 1]} style={StyleSheet.absoluteFill} />
			<View style={{ position: 'absolute', top: insets.top + padding, left: padding, right: padding }}>{header}</View>
			{series && (
				<View className="gap-2" style={{ position: 'absolute', bottom: 0, left: padding, right: padding }}>
					<SeriesTitle series={series} />
				</View>
			)}
		</View>
	)
}

/** Name, "library · n books" and the tags as pills. */
function SeriesTitle({ series }: { series: SeriesDetailDto }) {
	return (
		<>
			<Text className="text-3xl font-extrabold tablet:text-4xl">{series.name}</Text>
			<Text className="text-foreground-muted">{[series.libraryName, count(series.bookCount, 'book')].filter(Boolean).join(' · ')}</Text>
			{!!series.tags?.length && (
				<View className="flex-row flex-wrap gap-2 pt-1">
					{series.tags.map((tag) => (
						<FrostedPill key={tag} className="px-3 py-1">
							<Text size="sm">{tag}</Text>
						</FrostedPill>
					))}
				</View>
			)}
		</>
	)
}

/**
 * "Continue #3" (or "Read" to start), then round buttons: Favorite, Want to read, Mark all read (or unread
 * once everything is read) and About (summary and tag editing).
 */
function SeriesActions({ series }: { series: SeriesDetailDto }) {
	const queryClient = useQueryClient()
	const [busy, setBusy] = useState(false)
	const [error, setError] = useState<string>()
	const [about, setAbout] = useState(false)
	const next = series.continue
	const allRead = !!series.bookCount && series.finishedCount === series.bookCount

	const mark = async (read: boolean) => {
		if (!read && !(await confirm('Mark all unread?', `Your progress in all ${series.bookCount} books of ${series.name} is removed. Reading stats stay.`, 'Mark unread'))) {
			return
		}
		setBusy(true)
		setError(undefined)
		try {
			await (read ? seriesMarkRead(series.id!) : seriesMarkUnread(series.id!))
			// Progress shows on Home, lists and this page
			queryClient.invalidateQueries()
		} catch (e) {
			setError(errorMessage(e))
		} finally {
			setBusy(false)
		}
	}

	return (
		<View className="gap-2">
			<View className="flex-row flex-wrap items-center gap-2">
				{next && (
					<Button variant="brand" onPress={() => router.push(`/read/${next.bookId}`)} className="max-w-full flex-row gap-2">
						<Icon as={BookOpen} size={18} className="text-foreground-on-fill" />
						<Text numberOfLines={1} className="shrink">
							{`${next.started ? 'Continue' : 'Read'} ${next.number ? `#${next.number}` : next.title}`}
						</Text>
					</Button>
				)}
				<MarkButtons target="series" id={series.id!} favorite={series.favorite} wantToRead={series.wantToRead} />
				<RoundButton icon={allRead ? RotateCcw : CircleCheck} label={allRead ? 'Mark all unread' : 'Mark all read'} onPress={() => mark(!allRead)} disabled={busy} />
				<RoundButton icon={Info} label="About" onPress={() => setAbout(true)} />
			</View>
			{error && <Text className="text-fill-danger">{error}</Text>}
			{about && (
				<Sheet title={series.name ?? 'About'} onClose={() => setAbout(false)}>
					<View className="gap-4">
						{series.summary ? <Text className="leading-relaxed">{series.summary}</Text> : <Text className="text-foreground-muted">No summary.</Text>}
						<EditableTags target="series" id={series.id!} tags={series.tags ?? []} />
					</View>
				</Sheet>
			)}
		</View>
	)
}
