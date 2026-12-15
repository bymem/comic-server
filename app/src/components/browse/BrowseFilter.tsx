import { X } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { ScrollView, View } from 'react-native'

import { ReadingState, SmartListField } from '~/api/generated'
import { Chips } from '~/components/Chips'
import { Sheet } from '~/components/Sheet'
import { Button, Icon, RawInput, Text } from '~/components/ui'
import { ValuePicker } from '~/components/ValuePicker'
import { useDesktopLayout } from '~/lib/useDesktopLayout'
import { Pressable } from '~/components/ui/pressable'

/** The filters of a browse list (see the server's BrowseFilter); empty lists = not filtered. */
export type BrowseFilters = {
	readingStatus: ReadingState[]
	genres: string[]
	publishers: string[]
	ageRatings: string[]
	yearFrom?: number
	yearTo?: number
}

const noFilters: BrowseFilters = { readingStatus: [], genres: [], publishers: [], ageRatings: [] }

const readingStates = [
	{ value: ReadingState.Unread, label: 'Unread' },
	{ value: ReadingState.Reading, label: 'Reading' },
	{ value: ReadingState.Finished, label: 'Read' },
]

/**
 * A page's search and filters (the desktop toolbar). `params` goes straight into the series or book list
 * query; the search waits until typing pauses, so not every key press asks the server.
 */
export function useBrowseFilter() {
	const [search, setSearch] = useState('')
	const [debounced, setDebounced] = useState('')
	const [filters, setFilters] = useState(noFilters)
	useEffect(() => {
		const timer = setTimeout(() => setDebounced(search.trim()), 250)
		return () => clearTimeout(timer)
	}, [search])

	const params = {
		search: debounced || undefined,
		readingStatus: filters.readingStatus.length ? filters.readingStatus : undefined,
		genres: filters.genres.length ? filters.genres : undefined,
		publishers: filters.publishers.length ? filters.publishers : undefined,
		ageRatings: filters.ageRatings.length ? filters.ageRatings : undefined,
		yearFrom: filters.yearFrom,
		yearTo: filters.yearTo,
	}
	// How many filters are on (the filter button's badge)
	const count =
		filters.readingStatus.length + filters.genres.length + filters.publishers.length + filters.ageRatings.length + (filters.yearFrom != null || filters.yearTo != null ? 1 : 0)
	return { search, setSearch, filters, setFilters, params, count, clear: () => setFilters(noFilters) }
}

export type BrowseFilterState = ReturnType<typeof useBrowseFilter>

/** The filter panel: reading status, genres, publishers, age ratings and a year range. Changes apply at once. */
export function FilterSheet({ filter, onClose }: { filter: BrowseFilterState; onClose: () => void }) {
	const { filters, setFilters } = filter
	const set = (change: Partial<BrowseFilters>) => setFilters({ ...filters, ...change })
	return (
		<Sheet title="Filters" doneLabel="Done" onClose={onClose}>
			<View className="gap-5">
				<Section title="Reading status">
					<Chips
						label="Reading status"
						options={readingStates}
						selected={filters.readingStatus}
						onToggle={(state) =>
							set({ readingStatus: filters.readingStatus.includes(state) ? filters.readingStatus.filter((item) => item !== state) : [...filters.readingStatus, state] })
						}
					/>
				</Section>
				<Section title="Genres">
					<ValuePicker field={SmartListField.Genres} values={filters.genres} onChange={(genres) => set({ genres })} placeholder="Add a genre" />
				</Section>
				<Section title="Publishers">
					<ValuePicker field={SmartListField.Publisher} values={filters.publishers} onChange={(publishers) => set({ publishers })} placeholder="Add a publisher" />
				</Section>
				<Section title="Age rating">
					<ValuePicker field={SmartListField.AgeRating} values={filters.ageRatings} onChange={(ageRatings) => set({ ageRatings })} placeholder="Add an age rating" />
				</Section>
				<Section title="Year">
					<View className="flex-row items-center gap-2">
						<YearInput label="From" value={filters.yearFrom} onChange={(yearFrom) => set({ yearFrom })} />
						<Text className="text-foreground-muted">–</Text>
						<YearInput label="To" value={filters.yearTo} onChange={(yearTo) => set({ yearTo })} />
					</View>
				</Section>
				{filter.count > 0 && (
					<Button variant="secondary" onPress={filter.clear} className="self-start">
						<Text>Clear filters</Text>
					</Button>
				)}
			</View>
		</Sheet>
	)
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
	return (
		<View className="gap-2">
			<Text size="sm" className="font-semibold">
				{title}
			</Text>
			{children}
		</View>
	)
}

/** A four-digit year, or empty for no limit. */
function YearInput({ label, value, onChange }: { label: string; value?: number; onChange: (value: number | undefined) => void }) {
	const [text, setText] = useState(value == null ? '' : String(value))
	return (
		<RawInput
			value={text}
			onChangeText={(next) => {
				setText(next)
				const year = Number.parseInt(next, 10)
				onChange(/^\d{4}$/.test(next.trim()) ? year : undefined)
			}}
			keyboardType="number-pad"
			placeholder={label}
			aria-label={`Year ${label.toLowerCase()}`}
			maxLength={4}
			className="w-24"
		/>
	)
}

/** The filters that are on, as small chips under the toolbar; ✕ takes one off. */
export function ActiveFilters({ filter }: { filter: BrowseFilterState }) {
	const desktop = useDesktopLayout()
	const { filters, setFilters } = filter
	const chips: { key: string; label: string; remove: () => void }[] = [
		...filters.readingStatus.map((state) => ({
			key: `s${state}`,
			label: readingStates.find((item) => item.value === state)?.label ?? state,
			remove: () => setFilters({ ...filters, readingStatus: filters.readingStatus.filter((item) => item !== state) }),
		})),
		...filters.genres.map((genre) => ({ key: `g${genre}`, label: genre, remove: () => setFilters({ ...filters, genres: filters.genres.filter((item) => item !== genre) }) })),
		...filters.publishers.map((publisher) => ({
			key: `p${publisher}`,
			label: publisher,
			remove: () => setFilters({ ...filters, publishers: filters.publishers.filter((item) => item !== publisher) }),
		})),
		...filters.ageRatings.map((rating) => ({
			key: `a${rating}`,
			label: rating,
			remove: () => setFilters({ ...filters, ageRatings: filters.ageRatings.filter((item) => item !== rating) }),
		})),
	]
	if (filters.yearFrom != null || filters.yearTo != null) {
		chips.push({ key: 'year', label: `${filters.yearFrom ?? '…'} – ${filters.yearTo ?? '…'}`, remove: () => setFilters({ ...filters, yearFrom: undefined, yearTo: undefined }) })
	}
	if (chips.length === 0) {
		return null
	}
	if (!desktop) {
		// Phones: one row that swipes sideways; a tap anywhere on a chip takes it off (a finger-sized target)
		return (
			<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="items-center gap-2">
				{chips.map((chip) => (
					<Pressable
						key={chip.key}
						onPress={chip.remove}
						aria-label={`Remove ${chip.label}`}
						role="button"
						className="squircle h-9 flex-row items-center gap-1.5 rounded-full bg-background-surface pl-3.5 pr-3 active:opacity-70"
					>
						<Text size="sm">{chip.label}</Text>
						<Icon as={X} size={14} className="text-foreground-muted" />
					</Pressable>
				))}
				<Pressable onPress={filter.clear} className="h-9 justify-center px-2 active:opacity-70" role="button">
					<Text size="sm" className="text-foreground-muted">
						Clear all
					</Text>
				</Pressable>
			</ScrollView>
		)
	}
	return (
		<View className="flex-row flex-wrap items-center gap-1.5">
			{chips.map((chip) => (
				<View key={chip.key} className="squircle h-7 flex-row items-center gap-1 rounded-full bg-background-surface pl-3 pr-2">
					<Text size="xs">{chip.label}</Text>
					<Pressable onPress={chip.remove} hitSlop={6} aria-label={`Remove ${chip.label}`}>
						<Icon as={X} size={12} className="text-foreground-muted" />
					</Pressable>
				</View>
			))}
			<Pressable onPress={filter.clear} className="px-2 web:hover:opacity-80" role="button">
				<Text size="xs" className="text-foreground-muted">
					Clear all
				</Text>
			</Pressable>
		</View>
	)
}
