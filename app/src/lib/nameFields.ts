import { SmartListField } from '~/api/generated'

/**
 * The names on a book or series page that open the books sharing them (a writer, a character, a genre, a tag …):
 * the smart-list field each searches, and how its page is titled.
 */
export const nameFields = {
	[SmartListField.Writers]: { label: 'Writer', title: (name: string) => `Written by ${name}` },
	[SmartListField.Pencillers]: { label: 'Pencils', title: (name: string) => `Pencils by ${name}` },
	[SmartListField.Inkers]: { label: 'Inks', title: (name: string) => `Inks by ${name}` },
	[SmartListField.Colorists]: { label: 'Colors', title: (name: string) => `Colors by ${name}` },
	[SmartListField.Letterers]: { label: 'Letters', title: (name: string) => `Letters by ${name}` },
	[SmartListField.CoverArtists]: { label: 'Cover', title: (name: string) => `Covers by ${name}` },
	[SmartListField.Editors]: { label: 'Editor', title: (name: string) => `Edited by ${name}` },
	[SmartListField.Characters]: { label: 'Characters', title: (name: string) => `With ${name}` },
	[SmartListField.Teams]: { label: 'Teams', title: (name: string) => `With ${name}` },
	[SmartListField.Genres]: { label: 'Genre', title: (name: string) => name },
	[SmartListField.Publisher]: { label: 'Publisher', title: (name: string) => `Published by ${name}` },
	[SmartListField.Tags]: { label: 'Tag', title: (name: string) => name },
	[SmartListField.SeriesTags]: { label: 'Series tag', title: (name: string) => name },
} as const

export type NameField = keyof typeof nameFields

export function isNameField(field: string | undefined): field is NameField {
	return !!field && field in nameFields
}

/** Publisher is one text per book (matched whole); the others are lists of names. */
export function nameRule(field: NameField, name: string) {
	return field === SmartListField.Publisher
		? { field, operator: 'Is' as const, text: name }
		: { field, operator: 'AnyOf' as const, values: [name] }
}
