import { useQueryClient } from '@tanstack/react-query'
import { Image } from 'expo-image'
import { LinearGradient } from 'expo-linear-gradient'
import { router, useLocalSearchParams } from 'expo-router'
import { BookOpen, CircleCheck, Ellipsis, RotateCcw } from 'lucide-react-native'
import { type ReactNode, useState } from 'react'
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { errorMessage } from '~/api/fetcher'
import { BookSort, type SeriesDetailDto, seriesMarkRead, seriesMarkUnread, useBooksListInfinite, useSeriesGet } from '~/api/generated'
import { BookCard } from '~/components/browse/Cards'
import { Cover } from '~/components/browse/Cover'
import { CoverGrid } from '~/components/browse/CoverGrid'
import { MarkToggle } from '~/components/browse/MarkButtons'
import { SelectButtons, SelectionProvider, useSelection } from '~/components/browse/Selection'
import { EditableTags } from '~/components/browse/Tags'
import { FrostedPill } from '~/components/FrostedPill'
import { usePageBackground } from '~/components/PageChrome'
import { MenuButton, MenuItem } from '~/components/MenuButton'
import { ScreenHeader } from '~/components/Screen'
import { Button, Icon, Text } from '~/components/ui'
import { confirm, showError } from '~/lib/confirm'
import { count } from '~/lib/format'
import { useBrowseHref } from '~/lib/useBrowseHref'
import { useDesktopLayout } from '~/lib/useDesktopLayout'
import { useGrid } from '~/lib/useGrid'
import { cn } from '~/lib/utils'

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
		<ScreenHeader
			title=""
			compactTitle={data?.name ?? ''}
			backTo={href.root}
			actions={
				<View className="flex-row items-center gap-3">
					<SelectButtons selection={selection} allIds={items.map((book) => book.id!)} />
					{data && <SeriesMenu series={data} />}
				</View>
			}
		/>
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
							{data && <SeriesActions series={data} center={phone} />}
							{data && <SeriesAbout series={data} />}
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
				<View className="items-center gap-2" style={{ position: 'absolute', bottom: 0, left: padding, right: padding }}>
					<SeriesTitle series={series} center />
				</View>
			)}
		</View>
	)
}

/** Genre pills under a series' name: its most common ones (the server sends them most common first). */
const maxGenres = 3

/** Name, "library · n books" and the genres as pills (centred on phones, over the cover). */
function SeriesTitle({ series, center }: { series: SeriesDetailDto; center?: boolean }) {
	const align = center ? 'text-center' : undefined
	return (
		<>
			<Text className={cn('text-3xl font-extrabold tablet:text-4xl', align)}>{series.name}</Text>
			<Text className={cn('text-foreground-muted', align)}>{[series.libraryName, count(series.bookCount, 'book')].filter(Boolean).join(' · ')}</Text>
			{!!series.genres?.length && (
				<View className={cn('flex-row flex-wrap gap-2 pt-1', center && 'justify-center')}>
					{series.genres.slice(0, maxGenres).map((genre) => (
						<FrostedPill key={genre} className="max-w-full px-3 py-1">
							<Text size="sm" numberOfLines={1}>
								{genre}
							</Text>
						</FrostedPill>
					))}
				</View>
			)}
		</>
	)
}

/** "Continue #3" (or "Read" to start) as a big pill between the heart and the bookmark, like the reference. */
function SeriesActions({ series, center }: { series: SeriesDetailDto; center?: boolean }) {
	const next = series.continue
	return (
		<View className={cn('flex-row items-start gap-6', center && 'justify-center')}>
			<MarkToggle mark="favorite" target="series" id={series.id!} on={series.favorite} caption />
			{next && (
				<Button
					variant="brand"
					size="lg"
					onPress={() => router.push(`/read/${next.bookId}`)}
					// Books without a number would put their whole title here: just "Read" / "Continue" then
					aria-label={`${next.started ? 'Continue' : 'Read'} ${next.number ? `#${next.number}` : next.title}`}
					className="h-14 min-w-40 shrink flex-row gap-2"
					style={{ maxWidth: 224 }}
				>
					<Icon as={BookOpen} size={20} className="text-foreground-on-fill" />
					<Text numberOfLines={1} className="shrink">
						{`${next.started ? 'Continue' : 'Read'}${next.number ? ` #${next.number}` : ''}`}
					</Text>
				</Button>
			)}
			<MarkToggle mark="wantToRead" target="series" id={series.id!} on={series.wantToRead} caption />
		</View>
	)
}

/** The summary (three lines; tap for all of it) and the tags, with editing for those who may. */
function SeriesAbout({ series }: { series: SeriesDetailDto }) {
	const [open, setOpen] = useState(false)
	return (
		<View className="gap-3">
			{!!series.summary && (
				<Pressable onPress={() => setOpen(!open)} role="button" aria-label={open ? 'Show less' : 'Show the whole summary'} aria-expanded={open}>
					<Text className="leading-relaxed text-foreground-muted" numberOfLines={open ? undefined : 3}>
						{series.summary}
					</Text>
				</Pressable>
			)}
			<EditableTags target="series" id={series.id!} tags={series.tags ?? []} />
		</View>
	)
}

/** The header's "…" menu: Mark all read, or Mark all unread once everything is read. */
function SeriesMenu({ series }: { series: SeriesDetailDto }) {
	const queryClient = useQueryClient()
	const allRead = !!series.bookCount && series.finishedCount === series.bookCount

	const mark = async (read: boolean) => {
		if (!read && !(await confirm('Mark all unread?', `Your progress in all ${series.bookCount} books of ${series.name} is removed. Reading stats stay.`, 'Mark unread'))) {
			return
		}
		try {
			await (read ? seriesMarkRead(series.id!) : seriesMarkUnread(series.id!))
			// Progress shows on Home, lists and this page
			queryClient.invalidateQueries()
		} catch (e) {
			showError("Couldn't change it", errorMessage(e))
		}
	}

	return (
		<MenuButton
			label="More"
			size={44}
			menu={<MenuItem icon={allRead ? RotateCcw : CircleCheck} label={allRead ? 'Mark all unread' : 'Mark all read'} onPress={() => mark(!allRead)} />}
		>
			<Icon as={Ellipsis} size={20} className="text-foreground" />
		</MenuButton>
	)
}
