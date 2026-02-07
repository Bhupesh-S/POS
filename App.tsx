import React, { useEffect, useState } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { StatusBar, View, ActivityIndicator, Text, AppState, AppStateStatus } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

// Screens
import LoginScreen from './src/screens/LoginScreen';
import MainNavigator from './src/navigation/MainNavigator';
import { tokenManager, api, setUnauthorizedCallback } from './src/services/api';

// Database, Migration, and Sync
import database from './src/services/database';
import migrationService from './src/services/migration';
import actionSyncService from './src/services/actionSyncService';

type RootStackParamList = {
  Login: undefined;
  Main: undefined;
};

const Stack = createStackNavigator<RootStackParamList>();

const App: React.FC = () => {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadingMessage, setLoadingMessage] = useState<string>('Initializing...');

  useEffect(() => {
    initializeApp();
    
    // Set up unauthorized callback for automatic logout on 401
    setUnauthorizedCallback(() => {
      setIsAuthenticated(false);
    });

    // Listen for app state changes (foreground/background)
    const appStateSubscription = AppState.addEventListener('change', handleAppStateChange);

    // Cleanup
    return () => {
      setUnauthorizedCallback(() => {});
      appStateSubscription.remove();
      actionSyncService.stop();
    };
  }, []);

  const handleAppStateChange = (nextAppState: AppStateStatus) => {
    if (nextAppState === 'active') {
      // App came to foreground, trigger sync
      console.log('[App] App came to foreground, triggering sync...');
      actionSyncService.syncNow().catch(error => {
        console.error('[App] Error syncing on foreground:', error);
      });
    }
  };

  const initializeApp = async () => {
    try {
      // 1. Initialize SQLite database
      setLoadingMessage('Initializing database...');
      await database.initialize();
      console.log('[App] Database initialized');

      // 2. Run migration if needed (AsyncStorage → SQLite)
      setLoadingMessage('Checking for data migration...');
      const migrationResult = await migrationService.runMigration();
      
      if (migrationResult.success) {
        console.log('[App] Migration completed successfully');
      } else {
        console.error('[App] Migration failed:', migrationResult.error);
        // Continue anyway - fresh install scenario
      }

      // 3. Start background sync service
      setLoadingMessage('Starting sync service...');
      await actionSyncService.start();
      console.log('[App] Sync service started');

      // 4. Check authentication status
      setLoadingMessage('Checking authentication...');
      await checkAuthStatus();
    } catch (error) {
      console.error('[App] Initialization error:', error);
      setIsLoading(false);
    }
  };

  const checkAuthStatus = async () => {
    try {
      const token = await tokenManager.getToken();
      if (!token) {
        setIsAuthenticated(false);
        return;
      }

      // Validate token by calling /api/auth/me
      try {
        await api.getCurrentUser();
        setIsAuthenticated(true);
      } catch (error) {
        // Token is invalid or expired, clear it
        console.log('Token validation failed, clearing session');
        await tokenManager.clearAll();
        setIsAuthenticated(false);
      }
    } catch (error) {
      console.error('Error checking auth status:', error);
      setIsAuthenticated(false);
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogin = async () => {
    // Login is handled by LoginScreen which calls api.login()
    // This will set the token via tokenManager.setToken()
    setIsAuthenticated(true);
  };

  const handleLogout = async () => {
    try {
      await api.logout();
      setIsAuthenticated(false);
    } catch (error) {
      console.error('Logout error:', error);
      // Clear tokens even if logout API call fails
      await tokenManager.clearAll();
      setIsAuthenticated(false);
    }
  };

  if (isLoading) {
    return (
      <GestureHandlerRootView style={{ flex: 1 }}>
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#FFFFFF' }}>
          <ActivityIndicator size="large" color="#3B82F6" />
          <Text style={{ marginTop: 16, fontSize: 14, color: '#64748B' }}>
            {loadingMessage}
          </Text>
        </View>
      </GestureHandlerRootView>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <NavigationContainer>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
        <Stack.Navigator id="RootStack" screenOptions={{ headerShown: false }}>
          {!isAuthenticated ? (
            <Stack.Screen name="Login">
              {props => <LoginScreen {...props} onLogin={handleLogin} />}
            </Stack.Screen>
          ) : (
            <Stack.Screen name="Main">
              {props => <MainNavigator {...props} onLogout={handleLogout} />}
            </Stack.Screen>
          )}
        </Stack.Navigator>
      </NavigationContainer>
    </GestureHandlerRootView>
  );
};

export default App;
