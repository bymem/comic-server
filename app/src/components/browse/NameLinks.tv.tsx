import { router } from 'expo-router'
import { useContext } from 'react'
import { View } from 'react-native'

import { Text } from '~/components/ui'
import { Pressable, TVFocusedContext } from '~/components/ui/pressable'
import type { NameField } from '~/lib/nameFields'
import { useBrowseHref } from '~/lib/useBrowseHref'

/**
 * TV (NameLinks.tsx elsewhere): names in a line ("Frank Miller, Klaus Janson"), each a link to the books with that
 * name. The remote can't land on text, so each name is a control of its own.
 */
export function NameLinks({ field, names }: { field: NameField; names: string[] }) {
	const href = useBrowseHref()
	return (
		<View className="flex-row flex-wrap">
			{names.map((name, index) => (
				<Pressable key={name} tvFocus="self" role="link" onPress={() => router.push(href.name(field, name))}>
					<TVName name={name} last={index === names.length - 1} />
				</Pressable>
			))}
		</View>
	)
}

/** TV: a name, in the accent colour while the remote is on it. */
function TVName({ name, last }: { name: string; last: boolean }) {
	const focused = useContext(TVFocusedContext)
	return (
		<Text>
			<Text className={focused ? 'text-foreground-brand underline' : 'underline decoration-edge'}>{name}</Text>
			{!last && ', '}
		</Text>
	)
}
