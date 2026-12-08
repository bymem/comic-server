import AllSeriesScreen from '~/screens/AllSeriesScreen'

/** Home's "New series" → See all: every series, newest first. */
export default function NewSeries() {
	return <AllSeriesScreen initialSort="added" backTo="/" backLabel="Home" />
}
