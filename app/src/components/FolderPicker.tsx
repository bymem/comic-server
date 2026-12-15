import { ChevronRight, CornerLeftUp, Folder } from 'lucide-react-native'
import { ActivityIndicator, ScrollView, View } from 'react-native'

import { errorMessage } from '~/api/fetcher'
import { useLibrariesListFolders } from '~/api/generated'
import { Icon, Text } from '~/components/ui'
import { Pressable } from '~/components/ui/pressable'

type Props = {
	/** The folder being looked at; undefined = the media root. */
	path?: string
	onChange: (path: string) => void
}

/** Browses the server's media folders (admin). The folder being shown is the one that gets picked. */
export function FolderPicker({ path, onChange }: Props) {
	const { data, error, isLoading } = useLibrariesListFolders({ path })

	return (
		<View className="squircle overflow-hidden rounded-2xl border border-edge">
			<View className="flex-row items-center gap-2 border-b border-edge bg-background-surface px-3 py-2.5">
				<Icon as={Folder} size={16} className="text-foreground-muted" />
				<Text size="sm" className="flex-1 font-medium" numberOfLines={1}>
					{data?.path ?? path ?? '…'}
				</Text>
			</View>

			<ScrollView className="max-h-72">
				{isLoading && <ActivityIndicator className="p-4" />}
				{!!error && <Text className="p-3 text-fill-danger">{errorMessage(error)}</Text>}

				{data?.parentPath && (
					<Row icon={CornerLeftUp} label="Up" onPress={() => onChange(data.parentPath!)} />
				)}
				{data?.folders?.map((folder) => (
					<Row key={folder.path} icon={Folder} label={folder.name ?? ''} chevron onPress={() => onChange(folder.path!)} />
				))}
				{data && !data.folders?.length && <Text className="p-3 text-foreground-muted">No folders inside.</Text>}
			</ScrollView>
		</View>
	)
}

type RowProps = {
	icon: typeof Folder
	label: string
	chevron?: boolean
	onPress: () => void
}

function Row({ icon, label, chevron, onPress }: RowProps) {
	return (
		<Pressable
			onPress={onPress}
			className="min-h-11 flex-row items-center gap-3 border-b border-edge px-3 py-2.5 last:border-b-0 active:bg-background-surface web:hover:bg-background-surface"
		>
			<Icon as={icon} size={18} className="text-foreground-muted" />
			<Text className="flex-1" numberOfLines={1}>
				{label}
			</Text>
			{chevron && <Icon as={ChevronRight} size={16} className="text-foreground-muted" />}
		</Pressable>
	)
}
