import { ArrowUpDown, LayoutGrid, type LucideIcon, Rows3 } from 'lucide-react-native'
import { useRef, useState } from 'react'
import { Pressable, View } from 'react-native'

import { MenuButton, MenuDivider, MenuHeading, MenuItem } from '~/components/MenuButton'
import { Icon } from '~/components/ui'
import { cn } from '~/lib/utils'
import { coverSizes, useBrowseView } from '~/stores/browseView'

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
	fields: SortField<T>[]
	sort: Sort<T>
	onSort: (sort: Sort<T>) => void
}

/**
 * Desktop (Stump-like): the row above a grid with the cover size slider, the sort (field and direction)
 * and the grid/table switch. The left side is free for the page's own controls.
 */
export function BrowseToolbar<T extends string>({ fields, sort, onSort }: Props<T>) {
	const layout = useBrowseView((state) => state.layout)
	const setLayout = useBrowseView((state) => state.setLayout)
	return (
		<View className="flex-row items-center justify-end gap-1">
			{layout === 'grid' && <SizeSlider />}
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
			<View className="ml-1 flex-row rounded-md border border-edge">
				<LayoutButton icon={LayoutGrid} label="Grid" active={layout === 'grid'} onPress={() => setLayout('grid')} />
				<LayoutButton icon={Rows3} label="Table" active={layout === 'table'} onPress={() => setLayout('table')} />
			</View>
		</View>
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
