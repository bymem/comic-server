import { keepPreviousData } from '@tanstack/react-query'
import { router, useFocusEffect } from 'expo-router'
import { Clock, Search as SearchIcon } from 'lucide-react-native'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, View } from 'react-native'

import { useSearchSearch } from '~/api/generated'
import { SeriesCard } from '~/components/browse/Cards'
import { Cover } from '~/components/browse/Cover'
import { CoverRow } from '~/components/browse/CoverRow'
import { Screen } from '~/components/Screen'
import { Button, Icon, RawInput, Text } from '~/components/ui'
import { clearSearches, recentSearches, rememberSearch } from '~/lib/recentSearches'
import { useBrowseHref } from '~/lib/useBrowseHref'
import { useDesktopLayout } from '~/lib/useDesktopLayout'
import { useAuthStore } from '~/stores/auth'

/** Search series and books by name, as you type. With an empty box: the user's recent searches. */
export default function SearchScreen() {
	const desktop = useDesktopLayout()
	const href = useBrowseHref()
	const [text, setText] = useState('')
	const query = useDebounced(text.trim(), 250)

	const results = useSearchSearch({ q: query, limit: 30 }, { query: { enabled: query.length > 0, placeholderData: keepPreviousData } })
	const series = results.data?.series ?? []
	const books = results.data?.books ?? []

	const userId = useAuthStore((state) => state.user?.id) ?? ''
	const [recent, setRecent] = useState(() => recentSearches(userId))
	const remember = useCallback(() => {
		if (query && (series.length > 0 || books.length > 0)) {
			setRecent(rememberSearch(userId, query))
		}
	}, [query, series.length, books.length, userId])

	// A search counts once something was opened from it (leaving the page) or it was submitted
	const rememberRef = useRef(remember)
	rememberRef.current = remember
	useFocusEffect(useCallback(() => () => rememberRef.current(), []))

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
					onSubmitEditing={remember}
					className="flex-1 pl-10"
					aria-label="Search"
				/>
			</View>

			{query.length === 0 && recent.length > 0 && (
				<View className="max-w-2xl gap-1">
					<View className="flex-row items-center justify-between">
						<Text size="lg" className="font-semibold">
							Recent searches
						</Text>
						<Button
							variant="ghost"
							size="sm"
							onPress={() => {
								clearSearches(userId)
								setRecent([])
							}}
						>
							<Text className="text-foreground-brand">Clear</Text>
						</Button>
					</View>
					{recent.map((item) => (
						<Pressable
							key={item}
							onPress={() => setText(item)}
							role="button"
							aria-label={`Search for ${item}`}
							className="squircle min-h-11 flex-row items-center gap-3 rounded-xl px-2 active:bg-background-surface web:hover:bg-background-surface"
						>
							<Icon as={Clock} size={18} className="text-foreground-muted" />
							<Text numberOfLines={1} className="flex-1">
								{item}
							</Text>
						</Pressable>
					))}
				</View>
			)}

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
