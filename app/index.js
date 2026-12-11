import { LogBox } from 'react-native'

// Development only: NativeWind's helper library touches ImageBackground on the first render, which warns though we
// never use it. On TV the warning's pop-up also takes the remote's focus. Set here, before the app renders
LogBox.ignoreLogs(['ImageBackground is deprecated'])

import 'expo-router/entry'
