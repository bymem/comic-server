import { View } from 'react-native'

import {
	DayOfWeek,
	type LibraryDto,
	LibrarySource,
	LibraryType,
	ScanSchedule,
	type UpdateLibraryRequest,
} from '~/api/generated'
import { FolderPicker } from '~/components/FolderPicker'
import { Segmented } from '~/components/Segmented'
import { FieldLabel, Input, RawInput, Text } from '~/components/ui'

export type LibraryFormValues = {
	/** Only chosen when creating; fixed afterwards. */
	path?: string
	/** Empty = use the folder name. */
	name: string
	type: LibraryType
	source: LibrarySource
	scanSchedule: ScanSchedule
	scanIntervalHours: string
	/** "HH:MM", server time. */
	scanTime: string
	scanDayOfWeek: DayOfWeek
}

export const newLibraryValues: LibraryFormValues = {
	name: '',
	type: LibraryType.Comic,
	source: LibrarySource.Files,
	scanSchedule: ScanSchedule.Daily,
	scanIntervalHours: '6',
	scanTime: '03:00',
	scanDayOfWeek: DayOfWeek.Monday,
}

export function libraryFormValues(library: LibraryDto): LibraryFormValues {
	return {
		path: library.path ?? undefined,
		name: library.name ?? '',
		type: library.type ?? LibraryType.Comic,
		source: library.source ?? LibrarySource.Files,
		scanSchedule: library.scanSchedule ?? ScanSchedule.Daily,
		scanIntervalHours: String(library.scanIntervalHours ?? 6),
		scanTime: (library.scanTimeOfDay ?? '03:00').slice(0, 5),
		scanDayOfWeek: library.scanDayOfWeek ?? DayOfWeek.Monday,
	}
}

const folderName = (path?: string) => path?.split('/').filter(Boolean).pop() ?? ''
const timePattern = /^([01]?\d|2[0-3]):[0-5]\d$/

/** What's wrong with the values, or null when they can be saved. */
export function libraryFormError(values: LibraryFormValues, creating: boolean): string | null {
	if (creating && !values.path) {
		return 'Choose a folder.'
	}
	if (!(values.name || folderName(values.path))) {
		return 'Enter a name.'
	}
	const hours = Number(values.scanIntervalHours)
	if (values.scanSchedule === ScanSchedule.EveryHours && !(Number.isInteger(hours) && hours >= 1 && hours <= 23)) {
		return 'Scan every 1 to 23 hours.'
	}
	if ((values.scanSchedule === ScanSchedule.Daily || values.scanSchedule === ScanSchedule.Weekly) && !timePattern.test(values.scanTime)) {
		return 'Enter the time as HH:MM, e.g. 03:00.'
	}
	return null
}

/** The request body (the create request adds path + source). */
export function libraryRequest(values: LibraryFormValues): UpdateLibraryRequest {
	const [hours, minutes] = values.scanTime.split(':')
	return {
		name: values.name.trim() || folderName(values.path),
		type: values.type,
		scanSchedule: values.scanSchedule,
		scanIntervalHours: Number(values.scanIntervalHours) || 6,
		scanTimeOfDay: timePattern.test(values.scanTime) ? `${hours.padStart(2, '0')}:${minutes}:00` : '03:00:00',
		scanDayOfWeek: values.scanDayOfWeek,
	}
}

const typeOptions = [
	{ value: LibraryType.Comic, label: 'Comics' },
	{ value: LibraryType.Manga, label: 'Manga' },
	{ value: LibraryType.Book, label: 'Books' },
	{ value: LibraryType.Mixed, label: 'Mixed' },
] as const

const sourceOptions = [
	{ value: LibrarySource.Files, label: 'Files' },
	{ value: LibrarySource.ImageFolders, label: 'Image folders' },
] as const

const scheduleOptions = [
	{ value: ScanSchedule.Off, label: 'Off' },
	{ value: ScanSchedule.EveryHours, label: 'Hourly' },
	{ value: ScanSchedule.Daily, label: 'Daily' },
	{ value: ScanSchedule.Weekly, label: 'Weekly' },
] as const

const dayOptions = [
	{ value: DayOfWeek.Monday, label: 'Mon' },
	{ value: DayOfWeek.Tuesday, label: 'Tue' },
	{ value: DayOfWeek.Wednesday, label: 'Wed' },
	{ value: DayOfWeek.Thursday, label: 'Thu' },
	{ value: DayOfWeek.Friday, label: 'Fri' },
	{ value: DayOfWeek.Saturday, label: 'Sat' },
	{ value: DayOfWeek.Sunday, label: 'Sun' },
] as const

type Props = {
	values: LibraryFormValues
	onChange: (values: LibraryFormValues) => void
	/** Creating: folder and "books are" can be chosen (both are fixed after creation). */
	creating: boolean
}

/** Library settings, shared by first-run setup, "Add library" and the library's settings page. */
export function LibraryForm({ values, onChange, creating }: Props) {
	const set = <K extends keyof LibraryFormValues>(key: K, value: LibraryFormValues[K]) => onChange({ ...values, [key]: value })

	return (
		<View className="gap-6">
			{creating && (
				<View className="gap-1.5">
					<FieldLabel>Folder</FieldLabel>
					<FolderPicker path={values.path} onChange={(path) => set('path', path)} />
				</View>
			)}

			<Input label="Name" value={values.name} onChangeText={(name) => set('name', name)} placeholder={folderName(values.path) || 'e.g. Comics'} />

			<View className="gap-1.5">
				<FieldLabel>Type</FieldLabel>
				<Segmented options={typeOptions} value={values.type} onChange={(type) => set('type', type)} />
			</View>

			{creating && (
				<View className="gap-1.5">
					<FieldLabel>Books are</FieldLabel>
					<Segmented options={sourceOptions} value={values.source} onChange={(source) => set('source', source)} />
					<Text size="sm" className="text-foreground-muted">
						{values.source === LibrarySource.Files
							? 'Each CBZ, CBR, EPUB or PDF file is a book; each folder is a series.'
							: 'Each folder of images is a book (e.g. a chapter); the folder above it is the series.'}
					</Text>
				</View>
			)}

			<View className="gap-1.5">
				<FieldLabel>Scan for new files</FieldLabel>
				<Segmented options={scheduleOptions} value={values.scanSchedule} onChange={(schedule) => set('scanSchedule', schedule)} />

				{values.scanSchedule === ScanSchedule.EveryHours && (
					<View className="flex-row items-center gap-3 pt-2">
						<Text>Every</Text>
						<RawInput
							value={values.scanIntervalHours}
							onChangeText={(hours) => set('scanIntervalHours', hours.replace(/\D/g, ''))}
							keyboardType="number-pad"
							className="w-20"
						/>
						<Text>hours</Text>
					</View>
				)}

				{values.scanSchedule === ScanSchedule.Weekly && (
					<View className="pt-2">
						<Segmented options={dayOptions} value={values.scanDayOfWeek} onChange={(day) => set('scanDayOfWeek', day)} />
					</View>
				)}

				{(values.scanSchedule === ScanSchedule.Daily || values.scanSchedule === ScanSchedule.Weekly) && (
					<View className="flex-row items-center gap-3 pt-2">
						<Text>At</Text>
						<RawInput
							value={values.scanTime}
							onChangeText={(time) => set('scanTime', time)}
							placeholder="03:00"
							className="w-24"
							maxLength={5}
						/>
						<Text className="text-foreground-muted">server time</Text>
					</View>
				)}

				<Text size="sm" className="text-foreground-muted">
					{values.scanSchedule === ScanSchedule.Off
						? 'Only when you press "Scan now".'
						: 'Unchanged files are skipped, so scans are quick. "Scan now" is always available.'}
				</Text>
			</View>
		</View>
	)
}
