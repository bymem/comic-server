import { router } from 'expo-router'
import { Fragment, useContext } from 'react'
import { Platform, View } from 'react-native'

import { Text } from '~/components/ui'
import { Pressable, TVFocusedContext } from '~/components/ui/pressable'
import type { NameField } from '~/lib/nameFields'
import { useBrowseHref } from '~/lib/useBrowseHref'

/** Names in a line ("Frank Miller, Klaus Janson"), each a link to the books with that name. */
export function NameLinks({ field, names }: { field: NameField; names: string[] }) {
	const href = useBrowseHref()
	// TV: the remote can't land on text, so each name is a control of its own
	if (Platform.isTV) {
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
	return (
		<Text>
			{names.map((name, index) => (
				<Fragment key={name}>
					{index > 0 && ', '}
					<Text role="link" onPress={() => router.push(href.name(field, name))} className="underline decoration-edge underline-offset-4 web:hover:text-foreground-brand">
						{name}
					</Text>
				</Fragment>
			))}
		</Text>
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
