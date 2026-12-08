import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { ActivityIndicator, View } from 'react-native'

import { errorMessage } from '~/api/fetcher'
import {
	type SaveSmartListRequest,
	type SmartListGrouping,
	type SmartListSort,
	smartListsCreate,
	smartListsDelete,
	smartListsPreview,
	smartListsUpdate,
	useSmartListsGet,
} from '~/api/generated'
import { BookCard } from '~/components/browse/Cards'
import { CoverRow } from '~/components/browse/CoverRow'
import { Screen } from '~/components/Screen'
import { Segmented } from '~/components/Segmented'
import { RuleBuilder } from '~/components/smart/RuleBuilder'
import { Button, RawInput, Text } from '~/components/ui'
import { useRefreshSmartLists } from '~/hooks/useSmartListPins'
import { confirm } from '~/lib/confirm'
import { count } from '~/lib/format'
import { useBrowseHref } from '~/lib/useBrowseHref'

const empty: SaveSmartListRequest = { name: '', description: '', filter: { joiner: 'And', groups: [] }, grouping: 'None', sortBy: 'Name', sortDescending: false }

const sorts: { value: NonNullable<SmartListSort>; label: string }[] = [
	{ value: 'Name', label: 'Name' },
	{ value: 'DateAdded', label: 'Added' },
	{ value: 'ReleaseDate', label: 'Released' },
	{ value: 'SeriesNumber', label: 'Series #' },
	{ value: 'PageCount', label: 'Pages' },
]

/** Make or change a smart list (spec 6.4): name, rules, grouping, sort, with a live preview of what matches. */
export default function SmartListEditorScreen() {
	const { id } = useLocalSearchParams<{ id?: string }>()
	const existing = useSmartListsGet(id ?? '', { query: { enabled: !!id } })
	const refresh = useRefreshSmartLists()
	const href = useBrowseHref()
	const [draft, setDraft] = useState<SaveSmartListRequest | undefined>(id ? undefined : empty)
	const [error, setError] = useState<string>()
	const [saving, setSaving] = useState(false)

	// Start from the saved list once it has loaded
	useEffect(() => {
		if (existing.data && !draft) {
			const data = existing.data
			setDraft({
				name: data.name ?? '',
				description: data.description ?? '',
				filter: data.filter ?? empty.filter,
				grouping: data.grouping,
				sortBy: data.sortBy,
				sortDescending: data.sortDescending,
			})
		}
	}, [existing.data, draft])

	const preview = usePreview(draft)
	const update = (changes: Partial<SaveSmartListRequest>) => setDraft((current) => ({ ...current!, ...changes }))

	const save = async () => {
		if (!draft?.name?.trim()) {
			setError('Give the smart list a name.')
			return
		}
		setSaving(true)
		setError(undefined)
		try {
			const saved = id ? await smartListsUpdate(id, draft) : await smartListsCreate(draft)
			await refresh()
			if (id) {
				router.back()
			} else {
				router.replace(href.list(`smart/${saved.id}`))
			}
		} catch (e) {
			setError(errorMessage(e))
		} finally {
			setSaving(false)
		}
	}

	const remove = async () => {
		if (id && (await confirm('Delete this smart list?', `"${existing.data?.name}" is deleted. The books stay in the library.`, 'Delete'))) {
			await smartListsDelete(id)
			await refresh()
			router.dismissTo(href.lists)
		}
	}

	return (
		<Screen title={id ? 'Edit smart list' : 'New smart list'} backTo={id ? href.list(`smart/${id}`) : href.lists} backLabel={id ? 'Back' : 'Lists'}>
			{!draft && <ActivityIndicator />}
			{draft && (
				<View className="gap-6">
					<View className="gap-2">
						<RawInput value={draft.name ?? ''} onChangeText={(name) => update({ name })} placeholder="Name" aria-label="Name" maxLength={100} />
						<RawInput
							value={draft.description ?? ''}
							onChangeText={(description) => update({ description })}
							placeholder="Description (optional)"
							aria-label="Description"
							maxLength={500}
						/>
					</View>

					<Section title="Rules">
						<RuleBuilder filter={draft.filter} onChange={(filter) => update({ filter })} />
					</Section>

					<Section title="Group by">
						<Segmented<NonNullable<SmartListGrouping>>
							options={[
								{ value: 'None', label: 'None' },
								{ value: 'Series', label: 'Series' },
								{ value: 'Library', label: 'Library' },
							]}
							value={draft.grouping ?? 'None'}
							onChange={(grouping) => update({ grouping })}
						/>
					</Section>

					<Section title="Sort by">
						<Segmented options={sorts} value={draft.sortBy ?? 'Name'} onChange={(sortBy) => update({ sortBy })} />
						<Segmented
							options={[
								{ value: 'asc', label: 'Ascending' },
								{ value: 'desc', label: 'Descending' },
							]}
							value={draft.sortDescending ? 'desc' : 'asc'}
							onChange={(value) => update({ sortDescending: value === 'desc' })}
						/>
					</Section>

					<Section title="Preview">
						{preview.isError && <Text className="text-foreground-muted">{errorMessage(preview.error)}</Text>}
						{preview.data && (
							<Text className="text-foreground-muted" aria-live="polite">
								{preview.data.total === 0 ? 'No books match yet.' : `${count(preview.data.total ?? 0, 'book')} match`}
							</Text>
						)}
						<CoverRow
							title=""
							items={preview.data?.items ?? []}
							keyOf={(item) => item.book!.id!}
							renderItem={(item, width) => <BookCard book={item.book!} width={width} subtitle={item.group ?? item.book!.seriesName} />}
						/>
					</Section>

					{error && <Text className="text-fill-danger">{error}</Text>}
					<View className="flex-row flex-wrap gap-3">
						<Button variant="brand" onPress={save} disabled={saving}>
							<Text>{id ? 'Save' : 'Create smart list'}</Text>
						</Button>
						{id && (
							<Button variant="destructive" onPress={remove}>
								<Text className="text-fill-danger">Delete</Text>
							</Button>
						)}
					</View>
				</View>
			)}
		</Screen>
	)
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
	return (
		<View className="gap-2">
			<Text size="sm" className="px-1 font-semibold uppercase tracking-wide text-foreground-muted">
				{title}
			</Text>
			{children}
		</View>
	)
}

/** The first books matching the draft, fetched a moment after the last change. */
function usePreview(draft: SaveSmartListRequest | undefined) {
	const json = draft ? JSON.stringify({ filter: draft.filter, grouping: draft.grouping, sortBy: draft.sortBy, sortDescending: draft.sortDescending }) : ''
	const [settled, setSettled] = useState(json)
	useEffect(() => {
		const timer = setTimeout(() => setSettled(json), 400)
		return () => clearTimeout(timer)
	}, [json])

	return useQuery({
		queryKey: ['smart-list-preview', settled],
		queryFn: () => smartListsPreview(JSON.parse(settled), { limit: 12 }),
		enabled: !!settled,
		retry: false,
		placeholderData: keepPreviousData,
	})
}
