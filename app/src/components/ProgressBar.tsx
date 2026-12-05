import { View } from 'react-native'

/** A thin bar, 0–100. */
export function ProgressBar({ value }: { value: number }) {
	return (
		<View className="h-1.5 overflow-hidden rounded-full bg-background-surface-secondary" role="progressbar" aria-valuenow={value}>
			<View className="h-full rounded-full bg-fill-brand" style={{ width: `${Math.max(2, Math.min(100, value))}%` }} />
		</View>
	)
}
