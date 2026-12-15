import { useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { Pencil, Tag as TagIcon, X } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'

import { getBooksGetQueryKey, getSeriesGetQueryKey, getTagsListQueryKey, SmartListField, tagsApply, tagsSetBookTags, tagsSetSeriesTags, useTagsList } from '~/api/generated'
import { Sheet } from '~/components/Sheet'
import { SectionTitle } from '~/components/List'
import { Button, Icon, RawInput, Text } from '~/components/ui'
import { queryPath } from '~/lib/queryPath'
import { useBrowseHref } from '~/lib/useBrowseHref'
import { cn } from '~/lib/utils'
import { useAuthStore } from '~/stores/auth'
import { Pressable } from '~/components/ui/pressable'

const maxLength = 50

/** Admins and users with "Can edit metadata & tags" (spec 5.4). */
export function useCanEditTags() {
	return useAuthStore((state) => !!state.user && (!!state.user.isAdmin || !!state.user.canEditMetadata))
}

/** A book's or series' tags as chips (each opens the books or series' books with it), with an edit button for users who may change them. */
export function TagList({ tags, onEdit, target }: { tags: string[]; onEdit?: () => void; target: 'book' | 'series' }) {
	const href = useBrowseHref()
	if (tags.length === 0 && !onEdit) {
		return null
	}

	// No tags yet: just a small "Add tags" link for those who may edit
	if (tags.length === 0) {
		return (
			<Pressable onPress={onEdit} className="min-h-8 flex-row items-center gap-1.5 self-start web:hover:opacity-80" role="button" aria-label="Edit tags">
				<Icon as={TagIcon} size={14} className="text-foreground-muted" />
				<Text size="sm" className="text-foreground-muted">
					Add tags
				</Text>
			</Pressable>
		)
	}

	return (
		<View className="flex-row flex-wrap items-center gap-2">
			<Icon as={TagIcon} size={16} className="text-foreground-muted" />
			{tags.map((tag) => (
				<Pressable
					key={tag}
					onPress={() => router.push(href.name(target === 'book' ? SmartListField.Tags : SmartListField.SeriesTags, tag))}
					role="link"
					className="web:hover:opacity-80"
				>
					<Chip label={tag} />
				</Pressable>
			))}
			{onEdit && (
				<Pressable onPress={onEdit} className="h-8 w-8 items-center justify-center rounded-full web:hover:bg-background-surface" role="button" aria-label="Edit tags">
					<Icon as={Pencil} size={14} className="text-foreground-muted" />
				</Pressable>
			)}
		</View>
	)
}

/** Tags on a book or series page, with the editor for users who may change them (spec 6.1). */
export function EditableTags({ target, id, tags }: { target: 'book' | 'series'; id: string; tags: string[] }) {
	const queryClient = useQueryClient()
	const canEdit = useCanEditTags()
	const [editing, setEditing] = useState(false)

	const save = async (names: string[]) => {
		await (target === 'book' ? tagsSetBookTags(id, { names }) : tagsSetSeriesTags(id, { names }))
		await queryClient.invalidateQueries({ queryKey: target === 'book' ? getBooksGetQueryKey(id) : getSeriesGetQueryKey(id) })
	}

	return (
		<>
			<TagList tags={tags} target={target} onEdit={canEdit ? () => setEditing(true) : undefined} />
			{editing && <TagEditorSheet title="Tags" initial={tags} onSave={save} onClose={() => setEditing(false)} />}
		</>
	)
}

function Chip({ label, onRemove, active, onPress }: { label: string; onRemove?: () => void; active?: boolean; onPress?: () => void }) {
	const content = (
		<>
			<Text size="sm" className={cn(active && 'text-foreground-on-fill')}>
				{label}
			</Text>
			{onRemove && (
				<Pressable onPress={onRemove} aria-label={`Remove tag ${label}`} hitSlop={8}>
					<Icon as={X} size={14} className="text-foreground-muted" />
				</Pressable>
			)}
		</>
	)
	const className = cn('squircle flex-row items-center gap-1 rounded-full px-3 py-1', active ? 'bg-fill-danger' : 'bg-background-surface')
	if (onPress) {
		return (
			<Pressable onPress={onPress} className={className} role="checkbox" aria-checked={!!active} aria-label={label}>
				{content}
			</Pressable>
		)
	}
	return <View className={className}>{content}</View>
}

/** A field for a tag name with matching existing tags below it; Enter or a suggestion adds it. */
function TagInput({ exclude, onAdd }: { exclude: string[]; onAdd: (name: string) => void }) {
	const all = useTagsList()
	const [text, setText] = useState('')
	const query = text.trim().toLowerCase()
	const excluded = new Set(exclude.map((name) => name.toLowerCase()))
	const suggestions = (all.data ?? [])
		.filter((tag) => !excluded.has(tag.name!.toLowerCase()) && (!query || tag.name!.toLowerCase().includes(query)))
		.slice(0, 8)

	const add = (name: string) => {
		const clean = name.replace(/\s+/g, ' ').trim()
		if (clean && !excluded.has(clean.toLowerCase())) {
			onAdd(clean)
		}
		setText('')
	}

	return (
		<View className="gap-2">
			<RawInput value={text} onChangeText={setText} placeholder="Add a tag" aria-label="Tag name" maxLength={maxLength} onSubmitEditing={() => add(text)} />
			{suggestions.length > 0 && (
				<View className="flex-row flex-wrap gap-2">
					{suggestions.map((tag) => (
						<Pressable key={tag.id} onPress={() => add(tag.name!)} className="squircle rounded-full border border-edge px-3 py-1" role="button" aria-label={`Add tag ${tag.name}`}>
							<Text size="sm">+ {tag.name}</Text>
						</Pressable>
					))}
				</View>
			)}
		</View>
	)
}

/** Edits the tags of one book or series; saved when the sheet closes with Save. */
export function TagEditorSheet({ title, initial, onSave, onClose }: { title: string; initial: string[]; onSave: (tags: string[]) => Promise<unknown>; onClose: () => void }) {
	const queryClient = useQueryClient()
	const [tags, setTags] = useState(initial)
	const [error, setError] = useState<string>()

	const save = async () => {
		try {
			await onSave(tags)
			queryClient.invalidateQueries({ queryKey: getTagsListQueryKey() })
			onClose()
		} catch {
			setError("The tags couldn't be saved.")
		}
	}

	return (
		<Sheet title={title} onClose={save} doneLabel="Save">
			<View className="flex-row flex-wrap gap-2">
				{tags.map((tag) => (
					<Chip key={tag} label={tag} onRemove={() => setTags((current) => current.filter((item) => item !== tag))} />
				))}
				{tags.length === 0 && <Text className="text-foreground-muted">No tags yet.</Text>}
			</View>
			<TagInput exclude={tags} onAdd={(name) => setTags((current) => [...current, name])} />
			{error && <Text className="text-fill-danger">{error}</Text>}
		</Sheet>
	)
}

/** Select mode: tags to add to and tags to remove from all the chosen books. Other tags on them stay. */
export function ApplyTagsSheet({ bookIds, onClose }: { bookIds: string[]; onClose: () => void }) {
	const queryClient = useQueryClient()
	const all = useTagsList()
	const [add, setAdd] = useState<string[]>([])
	const [remove, setRemove] = useState<string[]>([])
	const [busy, setBusy] = useState(false)

	const apply = async () => {
		setBusy(true)
		try {
			await tagsApply({ bookIds, add, remove })
			queryClient.invalidateQueries({ predicate: (query) => /^\/api\/v1\/(books|tags)/.test(queryPath(query)) })
			onClose()
		} finally {
			setBusy(false)
		}
	}

	const toggleRemove = (name: string) => setRemove((current) => (current.includes(name) ? current.filter((item) => item !== name) : [...current, name]))

	return (
		<Sheet title={`Tags for ${bookIds.length === 1 ? '1 book' : `${bookIds.length} books`}`} onClose={onClose}>
			<View className="gap-2">
				<SectionTitle>Add</SectionTitle>
				{add.length > 0 && (
					<View className="flex-row flex-wrap gap-2">
						{add.map((tag) => (
							<Chip key={tag} label={tag} onRemove={() => setAdd((current) => current.filter((item) => item !== tag))} />
						))}
					</View>
				)}
				<TagInput exclude={add} onAdd={(name) => setAdd((current) => [...current, name])} />
			</View>

			{!!all.data?.length && (
				<View className="gap-2">
					<SectionTitle>Remove</SectionTitle>
					<View className="flex-row flex-wrap gap-2">
						{all.data.map((tag) => (
							<Chip key={tag.id} label={tag.name!} active={remove.includes(tag.name!)} onPress={() => toggleRemove(tag.name!)} />
						))}
					</View>
				</View>
			)}

			<Button variant="brand" onPress={apply} disabled={busy || (add.length === 0 && remove.length === 0)}>
				<Text>Apply</Text>
			</Button>
		</Sheet>
	)
}
