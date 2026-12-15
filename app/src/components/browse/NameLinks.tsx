import { router } from 'expo-router'
import { Fragment } from 'react'

import { Text } from '~/components/ui'
import type { NameField } from '~/lib/nameFields'
import { useBrowseHref } from '~/lib/useBrowseHref'

/** Names in a line ("Frank Miller, Klaus Janson"), each a link to the books with that name. (TV: NameLinks.tv.tsx.) */
export function NameLinks({ field, names }: { field: NameField; names: string[] }) {
	const href = useBrowseHref()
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

