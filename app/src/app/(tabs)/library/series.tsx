import { useLocalSearchParams } from 'expo-router'

import AllSeriesScreen from '~/screens/AllSeriesScreen'

/** Every series; "?sort=added" (the Library page's See all) opens it newest first. */
export default function Series() {
	const { sort } = useLocalSearchParams<{ sort?: string }>()
	return <AllSeriesScreen initialSort={sort === 'added' ? 'added' : 'name'} backTo="/library" backLabel="Library" />
}
