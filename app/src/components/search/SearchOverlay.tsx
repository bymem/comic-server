import { keepPreviousData } from '@tanstack/react-query'
import { router } from 'expo-router'
import { Clock, Search as SearchIcon, X } from 'lucide-react-native'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Platform, ScrollView, StyleSheet, View } from 'react-native'
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { useSearchSearch } from '~/api/generated'
import { SeriesCard } from '~/components/browse/Cards'
import { Cover } from '~/components/browse/Cover'
import { CoverRow } from '~/components/browse/CoverRow'
import { Frosted } from '~/components/Frosted'
import { Icon, RawInput, Text } from '~/components/ui'
import { clearSearches, recentSearches, rememberSearch } from '~/lib/recentSearches'
import { useBrowseHref } from '~/lib/useBrowseHref'
import { useAuthStore } from '~/stores/auth'
import { useSearchOverlay } from '~/stores/searchOverlay'
import { Pressable } from '~/components/ui/pressable'

/** The search overlay, when open. Lives in the tab layout, so results open inside the current tab. */
export function SearchOverlay() {
	const open = useSearchOverlay((state) => state.open)
	return open ? <SearchPanel /> : null
}

/**
 * Search series and books by name, as you type, over a blurred view of the page underneath.
 * With an empty box: the user's recent searches. Escape (web) or the X closes it.
 */
function SearchPanel() {
	const hide = useSearchOverlay((state) => state.hide)
	const insets = useSafeAreaInsets()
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

	// A search counts once something was opened from it, it was submitted, or the overlay was closed with results
	const close = useCallback(() => {
		remember()
		hide()
	}, [remember, hide])
	const closeRef = useRef(close)
	closeRef.current = close
	useEffect(() => {
		if (Platform.OS !== 'web') {
			return
		}
		const onKeyDown = (event: KeyboardEvent) => event.key === 'Escape' && closeRef.current()
		// Capture phase: the focused text field stops Escape from bubbling up
		window.addEventListener('keydown', onKeyDown, true)
		return () => window.removeEventListener('keydown', onKeyDown, true)
	}, [])

	return (
		<Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(120)} style={[StyleSheet.absoluteFill, { zIndex: 50 }]} role="dialog" aria-label="Search">
			{/* Full screen with results on it: a thicker tint than the sheets, so they stay readable */}
			<Frosted glass opacity={0.85} className="flex-1">
				<View className="w-full max-w-3xl flex-row items-center gap-3 self-center px-4 pb-3 tablet:px-6 desktop:px-5" style={{ paddingTop: insets.top + 16 }}>
					<View className="flex-1 flex-row items-center">
						<Icon as={SearchIcon} size={18} className="absolute left-4 z-10 text-foreground-muted" />
						<RawInput
							value={text}
							onChangeText={setText}
							placeholder="Series or book title"
							autoFocus
							autoCorrect={false}
							returnKeyType="search"
							onSubmitEditing={remember}
							className="h-12 flex-1 rounded-full border-edge bg-background-surface pl-11 desktop:h-12 desktop:rounded-full desktop:pl-11"
							aria-label="Search"
						/>
					</View>
					<Pressable onPress={close} aria-label="Close search" className="h-12 w-12 items-center justify-center rounded-full border border-edge bg-background-surface web:hover:opacity-80">
						<Icon as={X} size={20} className="text-foreground" />
					</Pressable>
				</View>

				<ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
					<View className="w-full max-w-3xl gap-5 self-center px-4 pt-2 tablet:px-6 desktop:px-5">
						{query.length === 0 && recent.length > 0 && (
							<View className="gap-3">
								<View className="flex-row items-center justify-between">
									<Text size="lg" className="font-bold">
										Recent searches
									</Text>
									<Pressable
										onPress={() => {
											clearSearches(userId)
											setRecent([])
										}}
										role="button"
										className="web:hover:opacity-80"
									>
										<Text size="sm" className="text-foreground-brand">
											Clear all
										</Text>
									</Pressable>
								</View>
								<View className="flex-row flex-wrap gap-2">
									{recent.map((item) => (
										<Pressable
											key={item}
											onPress={() => setText(item)}
											role="button"
											aria-label={`Search for ${item}`}
											className="flex-row items-center gap-1.5 rounded-full border border-edge bg-background-surface px-3.5 py-2 web:hover:border-edge-brand"
										>
											<Icon as={Clock} size={14} className="text-foreground-muted" />
											<Text size="sm" numberOfLines={1}>
												{item}
											</Text>
										</Pressable>
									))}
								</View>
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
									renderItem={(item, width) => <SeriesCard series={item} width={width} onOpen={close} />}
								/>

								{books.length > 0 && (
									<View className="gap-2">
										<Text size="lg" className="font-bold">
											Books
										</Text>
										{books.map((book) => (
											<Pressable
												key={book.id}
												onPress={() => {
													close()
													router.push(href.book(book.id!))
												}}
												role="link"
												className="squircle flex-row items-center gap-3 rounded-2xl p-1.5 active:bg-background-surface web:hover:bg-background-surface"
											>
												<View className="w-12">
													<Cover thumbnail={book.thumbnail} title={book.title ?? ''} />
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
					</View>
				</ScrollView>
			</Frosted>
		</Animated.View>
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
