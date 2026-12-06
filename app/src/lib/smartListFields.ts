import type { SmartListField, SmartListOperator, SmartListRuleDto } from '~/api/generated'

/** How a field's value is entered; decides the operators (mirrors the server's SmartListFilter). */
export type FieldType = 'text' | 'list' | 'choice' | 'number' | 'date' | 'flag'

type FieldInfo = {
	label: string
	type: FieldType
	/** Choice fields: the values and their labels. */
	options?: { value: string; label: string }[]
	/** Number fields: the unit shown next to the input. */
	unit?: string
}

export const fields: Record<NonNullable<SmartListField>, FieldInfo> = {
	FileName: { label: 'File name', type: 'text' },
	Size: { label: 'File size', type: 'number', unit: 'MB' },
	FileType: {
		label: 'File type',
		type: 'choice',
		options: [
			{ value: 'Cbz', label: 'CBZ' },
			{ value: 'Cbr', label: 'CBR' },
			{ value: 'Epub', label: 'EPUB' },
			{ value: 'Pdf', label: 'PDF' },
			{ value: 'ImageFolder', label: 'Image folder' },
		],
	},
	DateAdded: { label: 'Date added', type: 'date' },
	DateUpdated: { label: 'Date updated', type: 'date' },
	PageCount: { label: 'Page count', type: 'number', unit: 'pages' },
	Tags: { label: 'Tags', type: 'list' },
	ReadingStatus: {
		label: 'Reading status',
		type: 'choice',
		options: [
			{ value: 'Unread', label: 'Unread' },
			{ value: 'Reading', label: 'Reading' },
			{ value: 'Finished', label: 'Finished' },
		],
	},
	Favorite: { label: 'Favorite', type: 'flag' },
	WantToRead: { label: 'Want to read', type: 'flag' },
	Title: { label: 'Title', type: 'text' },
	Summary: { label: 'Summary', type: 'text' },
	Genres: { label: 'Genres', type: 'list' },
	Writers: { label: 'Writers', type: 'list' },
	Pencillers: { label: 'Pencillers', type: 'list' },
	Inkers: { label: 'Inkers', type: 'list' },
	Colorists: { label: 'Colorists', type: 'list' },
	Letterers: { label: 'Letterers', type: 'list' },
	CoverArtists: { label: 'Cover artists', type: 'list' },
	Editors: { label: 'Editors', type: 'list' },
	Publisher: { label: 'Publisher', type: 'text' },
	Imprint: { label: 'Imprint', type: 'text' },
	Characters: { label: 'Characters', type: 'list' },
	Teams: { label: 'Teams', type: 'list' },
	AgeRating: { label: 'Age rating', type: 'text' },
	Year: { label: 'Year', type: 'number' },
	Month: { label: 'Month', type: 'number' },
	Day: { label: 'Day', type: 'number' },
	SeriesName: { label: 'Series name', type: 'text' },
	SeriesTags: { label: 'Series tags', type: 'list' },
	SeriesFavorite: { label: 'Series is a favorite', type: 'flag' },
	SeriesWantToRead: { label: 'Series is in want to read', type: 'flag' },
	LibraryName: { label: 'Library name', type: 'text' },
}

/** The field picker's sections (spec 6.4's table). */
export const fieldSections: { title: string; fields: NonNullable<SmartListField>[] }[] = [
	{ title: 'Book', fields: ['FileName', 'Size', 'FileType', 'DateAdded', 'DateUpdated', 'PageCount', 'Tags', 'ReadingStatus', 'Favorite', 'WantToRead'] },
	{
		title: 'Book details',
		fields: [
			'Title', 'Summary', 'Genres', 'Writers', 'Pencillers', 'Inkers', 'Colorists', 'Letterers', 'CoverArtists', 'Editors',
			'Publisher', 'Imprint', 'Characters', 'Teams', 'AgeRating', 'Year', 'Month', 'Day',
		],
	},
	{ title: 'Series', fields: ['SeriesName', 'SeriesTags', 'SeriesFavorite', 'SeriesWantToRead'] },
	{ title: 'Library', fields: ['LibraryName'] },
]

type Op = NonNullable<SmartListOperator>

export const operators: Record<FieldType, { value: Op; label: string }[]> = {
	text: [
		{ value: 'Is', label: 'is' },
		{ value: 'IsNot', label: 'is not' },
		{ value: 'Contains', label: 'contains' },
		{ value: 'DoesNotContain', label: "doesn't contain" },
	],
	list: [
		{ value: 'AnyOf', label: 'any of' },
		{ value: 'NoneOf', label: 'none of' },
	],
	choice: [
		{ value: 'AnyOf', label: 'any of' },
		{ value: 'NoneOf', label: 'none of' },
	],
	number: [
		{ value: 'Equals', label: '=' },
		{ value: 'NotEquals', label: '≠' },
		{ value: 'Greater', label: '>' },
		{ value: 'GreaterOrEqual', label: '≥' },
		{ value: 'Less', label: '<' },
		{ value: 'LessOrEqual', label: '≤' },
		{ value: 'Range', label: 'range' },
	],
	date: [
		{ value: 'Equals', label: 'on' },
		{ value: 'NotEquals', label: 'not on' },
		{ value: 'Greater', label: 'after' },
		{ value: 'GreaterOrEqual', label: 'on or after' },
		{ value: 'Less', label: 'before' },
		{ value: 'LessOrEqual', label: 'on or before' },
		{ value: 'Range', label: 'between' },
	],
	flag: [
		{ value: 'Is', label: 'is' },
		{ value: 'IsNot', label: 'is not' },
	],
}

/** A fresh rule for a field: its first operator and an empty value (yes/no fields start at "yes"). */
export function newRule(field: NonNullable<SmartListField>): SmartListRuleDto {
	const type = fields[field].type
	return { field, operator: operators[type][0].value, flag: type === 'flag' ? true : undefined, values: type === 'list' || type === 'choice' ? [] : undefined }
}
