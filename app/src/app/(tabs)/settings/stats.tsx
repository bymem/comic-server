import { router } from 'expo-router'
import { Check } from 'lucide-react-native'
import { useState } from 'react'
import { ActivityIndicator, Pressable, View } from 'react-native'

import { errorMessage } from '~/api/fetcher'
import { type ReadingStatsDto, type StatsBarDto, StatsPeriod, useStatsGet } from '~/api/generated'
import { Cover } from '~/components/browse/Cover'
import { ListGroup, ListRow } from '~/components/List'
import { Screen } from '~/components/Screen'
import { Segmented } from '~/components/Segmented'
import { Icon, Text } from '~/components/ui'
import { count, localDate, readingTime } from '~/lib/format'
import { cn } from '~/lib/utils'

const PERIODS = [
	{ value: StatsPeriod.Week, label: 'Week' },
	{ value: StatsPeriod.Month, label: 'Month' },
	{ value: StatsPeriod.Year, label: 'Year' },
	{ value: StatsPeriod.All, label: 'All' },
] as const

type Period = (typeof PERIODS)[number]['value']

/** Settings → Reading stats (spec 1.6): your own reading time, pages and finished books, per day and per book. */
export default function StatsScreen() {
	const [period, setPeriod] = useState<Period>(StatsPeriod.Week)
	const stats = useStatsGet({ period }, { query: { staleTime: 0, placeholderData: (previous) => previous } })
	const data = stats.data

	return (
		<Screen title="Reading stats" backTo="/settings" backLabel="Settings" onRefresh={stats.refetch} refreshing={stats.isRefetching}>
			<Segmented options={PERIODS} value={period} onChange={setPeriod} />
			{stats.isLoading && <ActivityIndicator />}
			{stats.isError && <Text className="text-fill-danger">{errorMessage(stats.error)}</Text>}
			{data && (
				<>
					<View className="flex-row flex-wrap gap-3">
						<Tile label="Time read" value={readingTime(data.seconds)} />
						<Tile label="Pages read" value={(data.pagesRead ?? 0).toLocaleString()} />
						<Tile label="Books finished" value={(data.booksFinished ?? 0).toLocaleString()} />
						<Tile label="Days read" value={(data.activeDays ?? 0).toLocaleString()} />
					</View>
					<Chart stats={data} />
					<BookHistory stats={data} />
				</>
			)}
		</Screen>
	)
}

function Tile({ label, value }: { label: string; value: string }) {
	return (
		<View className="squircle flex-1 gap-1 rounded-2xl bg-background-surface p-4" style={{ minWidth: 140 }}>
			<Text size="sm" className="text-foreground-muted">
				{label}
			</Text>
			<Text size="2xl" className="font-bold">
				{value}
			</Text>
		</View>
	)
}

/** Reading time per day (Week, Month) or month (Year, All); tap a bar for its numbers. */
function Chart({ stats }: { stats: ReadingStatsDto }) {
	const bars = stats.bars ?? []
	const [selected, setSelected] = useState<StatsBarDto>()
	const max = Math.max(60, ...bars.map((bar) => bar.seconds ?? 0))
	const byMonth = !!stats.byMonth
	const many = bars.length > 14

	const name = (bar: StatsBarDto) =>
		byMonth
			? localDate(bar.date!).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
			: localDate(bar.date!).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })
	const describe = (bar: StatsBarDto) => `${name(bar)}: ${readingTime(bar.seconds)}, ${count(bar.pagesRead, 'page')}`

	// Short labels under the bars; with many bars only every few get one
	const label = (bar: StatsBarDto, index: number) => {
		const date = localDate(bar.date!)
		if (byMonth) {
			return bars.length > 12 && date.getMonth() !== 0 ? '' : date.toLocaleDateString(undefined, bars.length > 12 ? { year: '2-digit' } : { month: 'narrow' })
		}
		if (!many) {
			return date.toLocaleDateString(undefined, { weekday: 'narrow' })
		}
		return (bars.length - 1 - index) % 7 === 0 ? String(date.getDate()) : ''
	}

	return (
		<ListGroup title={byMonth ? 'Time read per month' : 'Time read per day'}>
			<View className="gap-2 p-4">
				<Text size="sm" className="min-h-5 text-foreground-muted">
					{selected ? describe(selected) : 'Tap a bar to see its day.'}
				</Text>
				<View className={cn('h-36 flex-row items-end', many ? 'gap-0.5' : 'gap-1.5')} role="list" aria-label="Reading time chart">
					{bars.map((bar) => {
						const height = Math.round(((bar.seconds ?? 0) / max) * 100)
						return (
							<Pressable
								key={bar.date}
								role="listitem"
								aria-label={describe(bar)}
								onPress={() => setSelected(bar)}
								className="h-full flex-1 justify-end"
							>
								<View
									className={cn('rounded-t-sm', bar === selected ? 'bg-fill-brand-hover' : 'bg-fill-brand', !bar.seconds && 'bg-background-surface-secondary')}
									style={{ height: `${Math.max(height, 2)}%` }}
								/>
							</Pressable>
						)
					})}
				</View>
				<View className={cn('flex-row', many ? 'gap-0.5' : 'gap-1.5')}>
					{bars.map((bar, index) => (
						<Text key={bar.date} size="xs" numberOfLines={1} className="flex-1 overflow-visible text-center text-foreground-muted">
							{label(bar, index)}
						</Text>
					))}
				</View>
			</View>
		</ListGroup>
	)
}

/** Books read in the period, last read first. Books that are gone can't be opened. */
function BookHistory({ stats }: { stats: ReadingStatsDto }) {
	const books = stats.books ?? []
	if (books.length === 0) {
		return <Text className="px-1 text-foreground-muted">No reading in this period.</Text>
	}
	return (
		<ListGroup title="Books">
			{books.map((book, index) => (
				<ListRow
					key={book.bookId ?? `gone-${index}`}
					leading={
						<View className="w-10">
							<Cover thumbnail={book.thumbnail} title={book.title ?? ''} />
						</View>
					}
					label={book.title ?? ''}
					description={[
						book.seriesName,
						`${readingTime(book.seconds)} · ${count(book.pagesRead, 'page')} · ${localDate(book.lastReadOn!).toLocaleDateString()}`,
					]
						.filter(Boolean)
						.join('\n')}
					right={book.finished ? <Icon as={Check} size={18} className="text-foreground-brand" aria-label="Finished" /> : undefined}
					onPress={book.bookId ? () => router.push(`/library/book/${book.bookId}`) : undefined}
				/>
			))}
		</ListGroup>
	)
}
