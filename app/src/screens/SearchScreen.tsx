import { keepPreviousData } from '@tanstack/react-query'
import { router } from 'expo-router'
import { Search as SearchIcon } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, View } from 'react-native'

import { useSearchSearch } from '~/api/generated'
import { SeriesCard } from '~/components/browse/Cards'
import { Cover } from '~/components/browse/Cover'
import { CoverRow } from '~/components/browse/CoverRow'
import { Screen } from '~/components/Screen'
import { Icon, RawInput, Text } from '~/components/ui'
import { useBrowseHref } from '~/lib/useBrowseHref'
import { useDesktopLayout } from '~/lib/useDesktopLayout'

/** Search series and books by name, as you type. */
export default function SearchScreen() {
	const desktop = useDesktopLayout()
	const href = useBrowseHref()
	const [text, setText] = useState('')
	const query = useDebounced(text.trim(), 250)

	const results = useSearchSearch({ q: query, limit: 30 }, { query: { enabled: query.length > 0, placeholderData: keepPreviousData } })
	const series = results.data?.series ?? []
	const books = results.data?.books ?? []

	return (
		<Screen title="Search" wide>
			<View className="max-w-2xl flex-row items-center">
				<Icon as={SearchIcon} size={18} className="absolute left-3 z-10 text-foreground-muted" />
				<RawInput
					value={text}
					onChangeText={setText}
					placeholder="Series or book title"
					autoFocus={desktop}
					autoCorrect={false}
					returnKeyType="search"
					className="flex-1 pl-10"
					aria-label="Search"
				/>
			</View>

			{results.isFetching && !results.data && <ActivityIndicator />}
			{query.length > 0 && results.data && series.length === 0 && books.length === 0 && (
				<Text className="text-foreground-muted">Nothing matches “{query}”.</Text>
			)}

			{query.length > 0 && (
				<>
					<CoverRow
						title="Series"
						items={series}
						keyOf={(item) => item.id!}
						renderItem={(item, width) => <SeriesCard series={item} width={width} />}
					/>

					{books.length > 0 && (
						<View className="max-w-2xl gap-2">
							<Text size="lg" className="font-semibold">
								Books
							</Text>
							{books.map((book) => (
								<Pressable
									key={book.id}
									onPress={() => router.push(href.book(book.id!))}
									role="link"
									className="squircle flex-row items-center gap-3 rounded-xl p-1 active:bg-background-surface web:hover:bg-background-surface"
								>
									<View className="w-12">
										<Cover thumbnail={book.thumbnail} title={book.title ?? ''} className="rounded" />
									</View>
									<View className="flex-1">
										<Text className="font-medium" numberOfLines={1}>
											{book.title}
										</Text>
										<Text size="sm" className="text-foreground-muted" numberOfLines={1}>
											{[book.seriesName, book.number && `#${book.number}`].filter(Boolean).join(' · ')}
										</Text>
									</View>
								</Pressable>
							))}
						</View>
					)}
				</>
			)}
		</Screen>
	)
}

/** The value, once it stopped changing for `delay` ms (no request per keystroke). */
function useDebounced(value: string, delay: number): string {
	const [debounced, setDebounced] = useState(value)
	useEffect(() => {
		const timer = setTimeout(() => setDebounced(value), delay)
		return () => clearTimeout(timer)
	}, [value, delay])
	return debounced
}
