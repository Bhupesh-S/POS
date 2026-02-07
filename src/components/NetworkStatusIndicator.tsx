import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, Animated } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { Wifi, WifiOff } from 'lucide-react-native';

interface NetworkStatusIndicatorProps {
  style?: any;
}

const NetworkStatusIndicator: React.FC<NetworkStatusIndicatorProps> = ({ style }) => {
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [fadeAnim] = useState(new Animated.Value(1));

  useEffect(() => {
    // Subscribe to network state changes
    const unsubscribe = NetInfo.addEventListener(state => {
      const online = state.isConnected && state.isInternetReachable !== false;
      
      // Animate fade when status changes
      if (online !== isOnline) {
        Animated.sequence([
          Animated.timing(fadeAnim, {
            toValue: 0.3,
            duration: 150,
            useNativeDriver: true,
          }),
          Animated.timing(fadeAnim, {
            toValue: 1,
            duration: 150,
            useNativeDriver: true,
          }),
        ]).start();
      }
      
      setIsOnline(online);
    });

    return () => unsubscribe();
  }, [isOnline, fadeAnim]);

  return (
    <Animated.View style={[styles.container, style, { opacity: fadeAnim }]}>
      <View style={[styles.dot, { backgroundColor: isOnline ? '#10B981' : '#F59E0B' }]} />
      {isOnline ? (
        <Wifi size={14} color="#10B981" strokeWidth={2.5} />
      ) : (
        <WifiOff size={14} color="#F59E0B" strokeWidth={2.5} />
      )}
      <Text style={[styles.text, { color: isOnline ? '#10B981' : '#F59E0B' }]}>
        {isOnline ? 'Online' : 'Offline'}
      </Text>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: '#F7F8FC',
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  text: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
});

export default NetworkStatusIndicator;
