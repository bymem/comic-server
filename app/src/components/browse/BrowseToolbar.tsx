import { ArrowDown, ArrowUp, ArrowUpDown, Filter, LayoutGrid, type LucideIcon, Rows3, Search } from 'lucide-react-native'
import { type ReactNode, useRef, useState } from 'react'
import { View } from 'react-native'

import { ActiveFilters, type BrowseFilterState, FilterSheet } from '~/components/browse/BrowseFilter'
import { OptionsMenu } from '~/components/browse/SortMenu'
import { FrostedCircle } from '~/components/FrostedCircle'
import { MenuButton, MenuDivider, MenuHeading, MenuItem } from '~/components/MenuButton'
import { Icon, RawInput, Text } from '~/components/ui'
import { cn } from '~/lib/utils'
import { coverSizes, useBrowseView } from '~/stores/browseView'
import { Pressable } from '~/components/ui/pressable'

/** One way to sort a page; `descending` is the direction it starts in (newest first, A–Z). */
export type SortField<T extends string> = { value: T; label: string; descending?: boolean }
export type Sort<T extends string> = { by: T; descending: boolean }

/** A page's sort: the field and its direction; picking a field starts it in that field's own direction. */
export function useSort<T extends string>(fields: SortField<T>[], initial: T) {
	const start = (by: T): Sort<T> => ({ by, descending: !!fields.find((field) => field.value === by)?.descending })
	const [sort, setSort] = useState(() => start(initial))
	return { sort, setSort, pick: (by: T) => setSort(start(by)) }
}

type Props<T extends string> = {
	/** The page's sorts; without them no sort button (a list with its own order). */
	fields?: SortField<T>[]
	sort?: Sort<T>
	onSort?: (sort: Sort<T>) => void
	/** The page's search and filters: a search box on the left, a filter button, and the filters that are on below. */
	filter?: BrowseFilterState
}

/**
 * Desktop (Stump-like): the row above a grid with the search box, the cover size slider, the filters,
 * the sort (field and direction) and the grid/table switch; the filters that are on show below it.
 */
export function BrowseToolbar<T extends string>({ fields, sort, onSort, filter }: Props<T>) {
	const layout = useBrowseView((state) => state.layout)
	const setLayout = useBrowseView((state) => state.setLayout)
	const [filtering, setFiltering] = useState(false)
	const [searchFocused, setSearchFocused] = useState(false)
	return (
		<View className="gap-2">
			<View className="flex-row items-center justify-end gap-1">
				{filter && (
					// The box shows focus on its own edge, not the theme's ring around the text field inside it
					<View
						className={cn(
							'squircle mr-auto h-8 w-60 flex-row items-center gap-2 rounded-lg border bg-background-surface pl-2.5',
							searchFocused ? 'border-edge-brand' : 'border-edge',
						)}
					>
						<Icon as={Search} size={14} className="text-foreground-muted" />
						<RawInput
							value={filter.search}
							onChangeText={filter.setSearch}
							placeholder="Search"
							aria-label="Search this page"
							onFocus={() => setSearchFocused(true)}
							onBlur={() => setSearchFocused(false)}
							style={{ outlineStyle: 'none' } as object}
							className="h-8 flex-1 border-0 bg-transparent px-0 desktop:h-8"
						/>
					</View>
				)}
				{layout === 'grid' && <SizeSlider />}
				{filter && (
					<Pressable
						onPress={() => setFiltering(true)}
						aria-label="Filters"
						role="button"
						className="squircle h-8 flex-row items-center justify-center gap-1 rounded-md px-2 web:hover:bg-background-surface-hover"
					>
						<Icon as={Filter} size={16} className={filter.count ? 'text-foreground-brand' : 'text-foreground-muted'} />
						{filter.count > 0 && (
							<Text size="xs" className="font-semibold text-foreground-brand">
								{filter.count}
							</Text>
						)}
					</Pressable>
				)}
				{fields && sort && onSort && (
					<MenuButton
						label="Sort"
						bare
						className="squircle h-8 w-8 items-center justify-center rounded-md web:hover:bg-background-surface-hover"
						menu={
							<>
								<MenuHeading>Sort by</MenuHeading>
								{fields.map((field) => (
									<MenuItem key={field.value} label={field.label} checked={sort.by === field.value} onPress={() => onSort({ by: field.value, descending: !!field.descending })} />
								))}
								<MenuDivider />
								<MenuItem label="Ascending" checked={!sort.descending} onPress={() => onSort({ ...sort, descending: false })} />
								<MenuItem label="Descending" checked={sort.descending} onPress={() => onSort({ ...sort, descending: true })} />
							</>
						}
					>
						<Icon as={ArrowUpDown} size={16} className="text-foreground-muted" />
					</MenuButton>
				)}
				<View className="ml-1 flex-row rounded-md border border-edge">
					<LayoutButton icon={LayoutGrid} label="Grid" active={layout === 'grid'} onPress={() => setLayout('grid')} />
					<LayoutButton icon={Rows3} label="Table" active={layout === 'table'} onPress={() => setLayout('table')} />
				</View>
			</View>
			{filter && <ActiveFilters filter={filter} />}
			{filter && filtering && <FilterSheet filter={filter} onClose={() => setFiltering(false)} />}
		</View>
	)
}

/**
 * Phones: a page's round filter button and its Options menu, side by side in the page header (the desktop
 * toolbar's job). The menu has the sort, when the page has one, above the page's own actions (`children`);
 * the filters that are on show under the title as ActiveFilters. No search here: the tab bar's search is it.
 */
export function PhoneActions<T extends string>({
	fields,
	sort,
	onSort,
	filter,
	children,
	divider = !!children,
}: Props<T> & { children?: ReactNode; /** A line between the sort and the page's actions (off when they render nothing). */ divider?: boolean }) {
	const [filtering, setFiltering] = useState(false)
	const sortable = fields && sort && onSort
	return (
		<View className="flex-row items-center gap-2">
			{filter && (
				<Pressable onPress={() => setFiltering(true)} aria-label={filter.count ? `Filters, ${filter.count} on` : 'Filters'} role="button" className="web:hover:opacity-80">
					<FrostedCircle size={44}>
						<Icon as={Filter} size={20} className={filter.count ? 'text-foreground-brand' : 'text-foreground'} />
						{/* A dot while any filter is on */}
						{filter.count > 0 && <View className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-fill-brand" />}
					</FrostedCircle>
				</Pressable>
			)}
			{(sortable || children) && (
				<OptionsMenu>
					{sortable && <SortFieldItems fields={fields} sort={sort} onSort={onSort} />}
					{sortable && divider && <MenuDivider />}
					{children}
				</OptionsMenu>
			)}
			{filter && filtering && <FilterSheet filter={filter} onClose={() => setFiltering(false)} />}
		</View>
	)
}

/** "Sort by" in a menu: the page's fields, the current one with its direction's arrow; picking it again flips the direction. */
function SortFieldItems<T extends string>({ fields, sort, onSort }: { fields: SortField<T>[]; sort: Sort<T>; onSort: (sort: Sort<T>) => void }) {
	return (
		<>
			<MenuHeading>Sort by</MenuHeading>
			{fields.map((field) => (
				<MenuItem
					key={field.value}
					label={field.label}
					checked={sort.by === field.value}
					checkIcon={sort.descending ? ArrowDown : ArrowUp}
					onPress={() => onSort(sort.by === field.value ? { ...sort, descending: !sort.descending } : { by: field.value, descending: !!field.descending })}
				/>
			))}
		</>
	)
}

function LayoutButton({ icon, label, active, onPress }: { icon: LucideIcon; label: string; active: boolean; onPress: () => void }) {
	return (
		<Pressable
			onPress={onPress}
			role="radio"
			aria-checked={active}
			aria-label={label}
			className={cn('h-8 w-8 items-center justify-center', active ? 'bg-background-surface-hover' : 'web:hover:bg-background-surface')}
		>
			<Icon as={icon} size={16} className={active ? 'text-foreground' : 'text-foreground-muted'} />
		</Pressable>
	)
}

/** Track length of the cover size slider. */
const track = 96

/** Drag (or click) along a short track to make the grid's covers smaller or bigger. */
function SizeSlider() {
	const size = useBrowseView((state) => state.coverSize)
	const setSize = useBrowseView((state) => state.setCoverSize)
	const share = (size - coverSizes.min) / (coverSizes.max - coverSizes.min)
	// The track's left edge on the page, from where the drag started: the pointer may leave the track while dragging
	const origin = useRef(0)
	const move = (x: number) => {
		const clamped = Math.min(track, Math.max(0, x))
		setSize(Math.round(coverSizes.min + (clamped / track) * (coverSizes.max - coverSizes.min)))
	}
	return (
		<View className="mr-2 flex-row items-center gap-2">
			<Icon as={LayoutGrid} size={13} className="text-foreground-muted" />
			<View
				role="slider"
				aria-label="Cover size"
				aria-valuemin={coverSizes.min}
				aria-valuemax={coverSizes.max}
				aria-valuenow={size}
				className="h-6 justify-center"
				style={{ width: track }}
				onStartShouldSetResponder={() => true}
				onMoveShouldSetResponder={() => true}
				onResponderGrant={(event) => {
					origin.current = event.nativeEvent.pageX - event.nativeEvent.locationX
					move(event.nativeEvent.locationX)
				}}
				onResponderMove={(event) => move(event.nativeEvent.pageX - origin.current)}
			>
				<View className="h-1 rounded-full bg-background-surface-hover" pointerEvents="none">
					<View className="h-1 rounded-full bg-fill-brand" style={{ width: share * track }} />
				</View>
				<View className="absolute h-3.5 w-3.5 rounded-full border-2 border-fill-brand bg-background" style={{ left: share * track - 7 }} pointerEvents="none" />
			</View>
			<Icon as={LayoutGrid} size={17} className="text-foreground-muted" />
		</View>
	)
}
