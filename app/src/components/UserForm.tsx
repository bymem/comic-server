import { View } from 'react-native'

import { type UpdateUserRequest, type UserDto, useLibrariesList } from '~/api/generated'
import { Chips } from '~/components/Chips'
import { ListGroup, SwitchRow } from '~/components/List'
import { FieldLabel, Input, Text } from '~/components/ui'
import { ageChoices, ageLabel } from '~/lib/ageRatings'

export type UserFormValues = Required<Pick<UpdateUserRequest, 'isAdmin' | 'canDownload' | 'canEditMetadata' | 'hideUnrated'>> & {
	username: string
	ageLimit: number | null
	hiddenLibraryIds: string[]
}

export function userFormValues(user?: UserDto): UserFormValues {
	return {
		username: user?.username ?? '',
		isAdmin: user?.isAdmin ?? false,
		canDownload: user?.canDownload ?? true,
		canEditMetadata: user?.canEditMetadata ?? false,
		ageLimit: user?.ageLimit ?? null,
		hideUnrated: user?.hideUnrated ?? false,
		hiddenLibraryIds: user?.hiddenLibraryIds ?? [],
	}
}

/** Age limits offered for users: every rating below 18 (18 would be "no limit"). */
const limitOptions = [{ value: -1, label: 'No limit' }, ...ageChoices.filter((age) => age > 0 && age < 18).map((age) => ({ value: age, label: `Up to ${ageLabel(age)}` }))]

/** Role, toggles and restrictions of a user (spec 5.4–5.6); shared by Add user and the user's page. */
export function UserForm({ values, onChange }: { values: UserFormValues; onChange: (values: UserFormValues) => void }) {
	const libraries = useLibrariesList()
	const set = (changes: Partial<UserFormValues>) => onChange({ ...values, ...changes })

	return (
		<>
			<Input label="Username" value={values.username} onChangeText={(username) => set({ username })} autoCapitalize="none" autoCorrect={false} />

			<ListGroup title="Role & permissions">
				<SwitchRow label="Admin" description="Users, libraries, scans and server settings" value={values.isAdmin} onChange={(isAdmin) => set({ isAdmin })} />
				<SwitchRow label="Can download" description="Download books for offline reading in the app" value={values.canDownload} onChange={(canDownload) => set({ canDownload })} />
				<SwitchRow label="Can edit metadata & tags" value={values.canEditMetadata} onChange={(canEditMetadata) => set({ canEditMetadata })} />
			</ListGroup>

			{values.isAdmin ? (
				<Text className="px-1 text-foreground-muted">Admins see every library and book, so they have no age limit or hidden libraries.</Text>
			) : (
				<>
					<View className="gap-2">
						<FieldLabel>Age limit</FieldLabel>
						<Chips
							options={limitOptions}
							selected={[values.ageLimit ?? -1]}
							onToggle={(value) => set({ ageLimit: value === -1 ? null : value, hideUnrated: value === -1 ? false : values.hideUnrated })}
							label="Age limit"
						/>
					</View>
					{values.ageLimit != null && (
						<ListGroup footer="Many comics have no rating. Tick this for young children.">
							<SwitchRow label="Also hide books without a rating" value={values.hideUnrated} onChange={(hideUnrated) => set({ hideUnrated })} />
						</ListGroup>
					)}

					{!!libraries.data?.length && (
						<ListGroup title="Libraries" footer="Switched-off libraries are hidden everywhere for this user.">
							{libraries.data.map((library) => {
								const hidden = values.hiddenLibraryIds.includes(library.id!)
								return (
									<SwitchRow
										key={library.id}
										label={library.name ?? ''}
										value={!hidden}
										onChange={(visible) =>
											set({
												hiddenLibraryIds: visible ? values.hiddenLibraryIds.filter((id) => id !== library.id) : [...values.hiddenLibraryIds, library.id!],
											})
										}
									/>
								)
							})}
						</ListGroup>
					)}
				</>
			)}
		</>
	)
}

/** One line about a user for the users list: role and restrictions. */
export function userSummary(user: UserDto): string {
	if (user.isAdmin) {
		return 'Admin'
	}
	const parts = ['Reader']
	if (user.ageLimit != null) {
		parts.push(`up to ${ageLabel(user.ageLimit)}`)
	}
	if (user.hiddenLibraryIds?.length) {
		parts.push(`${user.hiddenLibraryIds.length} hidden ${user.hiddenLibraryIds.length === 1 ? 'library' : 'libraries'}`)
	}
	return parts.join(' · ')
}
