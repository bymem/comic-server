import { View } from 'react-native'

import { Text } from '~/components/ui'

/** A number with its label in a rounded tile; tiles in a wrapping row fit two per row on a phone. */
export function StatTile({ label, value }: { label: string; value: string }) {
	return (
		<View className="squircle flex-1 gap-1 rounded-2xl bg-background-surface p-4" style={{ minWidth: 140 }}>
			<Text size="sm" className="text-foreground-muted">
				{label}
			</Text>
			<Text size="2xl" className="font-bold">
				{value}
			</Text>
		</View>
	)
}
