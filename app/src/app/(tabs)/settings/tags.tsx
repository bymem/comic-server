import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { ActivityIndicator, View } from 'react-native'

import { errorMessage } from '~/api/fetcher'
import { type TagDto, tagsDelete, tagsRename, useTagsList } from '~/api/generated'
import { ListGroup, ListRow } from '~/components/List'
import { Screen } from '~/components/Screen'
import { Button, RawInput, Text } from '~/components/ui'
import { confirm } from '~/lib/confirm'
import { queryPath } from '~/lib/queryPath'

/** Settings → Tags (admin, spec 6.1): rename, merge (rename to an existing name) and delete tags. */
export default function TagsSettingsScreen() {
	const queryClient = useQueryClient()
	const tags = useTagsList({ query: { staleTime: 0 } })
	const [open, setOpen] = useState<string>()

	// Tags show on book and series pages too
	const refresh = () => queryClient.invalidateQueries({ predicate: (query) => /^\/api\/v1\/(tags|books|series)/.test(queryPath(query)) })

	return (
		<Screen title="Tags" backTo="/settings" backLabel="Settings" onRefresh={tags.refetch} refreshing={tags.isRefetching}>
			{tags.isLoading && <ActivityIndicator />}
			{tags.data?.length === 0 && <Text className="text-foreground-muted">No tags yet. Add them on a book's or series' page.</Text>}
			{!!tags.data?.length && (
				<ListGroup footer="Renaming a tag to the name of another tag merges the two.">
					{tags.data.map((tag) =>
						open === tag.id ? (
							<TagEditor
								key={tag.id}
								tag={tag}
								onDone={() => {
									setOpen(undefined)
									refresh()
								}}
							/>
						) : (
							<ListRow key={tag.id} label={tag.name ?? ''} description={usage(tag)} onPress={() => setOpen(tag.id)} />
						),
					)}
				</ListGroup>
			)}
		</Screen>
	)
}

function TagEditor({ tag, onDone }: { tag: TagDto; onDone: () => void }) {
	const [name, setName] = useState(tag.name ?? '')
	const [error, setError] = useState<string>()

	const save = async () => {
		const clean = name.trim()
		if (!clean || clean === tag.name) {
			onDone()
			return
		}
		try {
			await tagsRename(tag.id!, { name: clean })
			onDone()
		} catch (e) {
			setError(errorMessage(e))
		}
	}

	const remove = async () => {
		if (await confirm(`Delete "${tag.name}"?`, `The tag is removed from ${usage(tag)}.`, 'Delete')) {
			await tagsDelete(tag.id!)
			onDone()
		}
	}

	return (
		<View className="gap-3 p-4">
			<RawInput value={name} onChangeText={setName} aria-label="Tag name" maxLength={50} onSubmitEditing={save} autoFocus />
			{error && <Text className="text-fill-danger">{error}</Text>}
			<View className="flex-row gap-2">
				<Button variant="brand" size="sm" onPress={save}>
					<Text>Save</Text>
				</Button>
				<Button variant="ghost" size="sm" onPress={onDone}>
					<Text>Cancel</Text>
				</Button>
				<View className="flex-1" />
				<Button variant="destructive" size="sm" onPress={remove}>
					<Text className="text-fill-danger">Delete</Text>
				</Button>
			</View>
		</View>
	)
}

/** "3 books, 1 series" */
function usage(tag: TagDto): string {
	const parts: string[] = []
	if (tag.bookCount) {
		parts.push(tag.bookCount === 1 ? '1 book' : `${tag.bookCount} books`)
	}
	if (tag.seriesCount) {
		parts.push(`${tag.seriesCount} series`)
	}
	return parts.join(', ') || 'nothing visible'
}
