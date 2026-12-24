import 'react-native-gesture-handler';
import React from 'react';
import {NavigationContainer, DarkTheme} from '@react-navigation/native';
import {createStackNavigator} from '@react-navigation/stack';
import {StatusBar, Platform} from 'react-native';
import Toast from 'react-native-toast-message';
import {SafeAreaProvider} from 'react-native-safe-area-context';

import HomeScreen from './app/index';
import DetailScreen from './app/detail';
import PlayScreen from './app/play';
import SearchScreen from './app/search';
import LiveScreen from './app/live';
import SettingsScreen from './app/settings';
import FavoritesScreen from './app/favorites';
import LoginModal from './components/LoginModal';
import {UpdateModal} from './components/UpdateModal';

const Stack = createStackNavigator();

export default function App() {
  return (
    <SafeAreaProvider>
      <NavigationContainer theme={DarkTheme}>
        <StatusBar barStyle="light-content" backgroundColor="#000" />
        <Stack.Navigator screenOptions={{headerShown: false}}>
          <Stack.Screen name="index" component={HomeScreen} />
          <Stack.Screen name="detail" component={DetailScreen} />
          {Platform.OS !== 'web' && <Stack.Screen name="play" component={PlayScreen} />}
          <Stack.Screen name="search" component={SearchScreen} />
          <Stack.Screen name="live" component={LiveScreen} />
          <Stack.Screen name="settings" component={SettingsScreen} />
          <Stack.Screen name="favorites" component={FavoritesScreen} />
        </Stack.Navigator>
        <Toast ref={(ref) => Toast.setRef(ref)} />
        <LoginModal />
        <UpdateModal />
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
