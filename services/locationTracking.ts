import * as Location from 'expo-location';
import { io, Socket } from 'socket.io-client';
import { Alert } from 'react-native';
import api from './api';
import { API_URL } from '../src/config/env';

let socket: Socket | null = null;
let locationSubscription: Location.LocationSubscription | null = null;
let currentTrackingUserId: string | null = null;

// Get Socket Server URL from Axios Base URL or .env
const getSocketServerUrl = () => {
  const baseURL = api.defaults.baseURL || API_URL || 'https://serverqlkhohcm.daututh79.com/api';
  return baseURL.replace(/\/api\/?$/, '');
};

// 1. Request location permissions upon login / app startup (Step 1: Foreground, Step 2: Background "Allow all the time")
export const requestLocationPermissions = async (): Promise<boolean> => {
  try {
    const { status: foregroundStatus } = await Location.requestForegroundPermissionsAsync();
    if (foregroundStatus !== 'granted') {
      Alert.alert(
        'Quyền vị trí bị từ chối',
        'Ứng dụng cần quyền vị trí GPS để thực hiện Chấm công và Bắt đầu ca làm việc.'
      );
      return false;
    }

    // Step 2: Request Background Location ("Cho phép mọi lúc" / "Allow all the time")
    try {
      const { status: backgroundStatus } = await Location.requestBackgroundPermissionsAsync();
      if (backgroundStatus !== 'granted') {
        console.log('Quyền vị trí ngầm (Allow all the time) chưa được cấp.');
      }
    } catch (bgErr) {
      console.log('Lỗi khi xin quyền vị trí ngầm:', bgErr);
    }

    return true;
  } catch (error) {
    console.error('Lỗi khi xin quyền GPS:', error);
    return false;
  }
};

// 2. Start Live GPS Tracking upon Check-in (VÀO CA)
export const startLiveTracking = async (userId: string): Promise<boolean> => {
  try {
    if (!userId) return false;

    // Ensure permissions are granted
    const hasPermission = await requestLocationPermissions();
    if (!hasPermission) return false;

    currentTrackingUserId = userId;
    const socketUrl = getSocketServerUrl();

    // Initialize Socket.IO connection if not connected
    if (!socket || !socket.connected) {
      socket = io(socketUrl, {
        transports: ['websocket', 'polling'],
        reconnection: true
      });

      socket.on('connect', () => {
        console.log('📱 Mobile App connected to Tracking Socket:', socket?.id);
      });

      socket.on('disconnect', () => {
        console.log('📱 Mobile App disconnected from Tracking Socket');
      });
    }

    // Get current position immediately
    const initialLocation = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced
    });

    const { latitude, longitude, heading, speed } = initialLocation.coords;

    // Send start tracking signal to backend
    socket.emit('client:start-tracking', {
      userId,
      latitude,
      longitude,
      heading: heading || 0,
      speed: (speed || 0) * 3.6 // convert m/s to km/h
    });

    // Clean up existing subscriber if any
    if (locationSubscription) {
      locationSubscription.remove();
      locationSubscription = null;
    }

    // Subscribe to periodic GPS updates (every 5 seconds or 10 meters movement)
    locationSubscription = await Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.Balanced,
        timeInterval: 5000,
        distanceInterval: 10
      },
      (location) => {
        if (!socket || !socket.connected || !currentTrackingUserId) return;
        const coords = location.coords;

        socket.emit('client:location-update', {
          userId: currentTrackingUserId,
          latitude: coords.latitude,
          longitude: coords.longitude,
          heading: coords.heading || 0,
          speed: (coords.speed || 0) * 3.6
        });
      }
    );

    console.log(`🟢 Đã bắt đầu chia sẻ vị trí GPS Live cho User ID: ${userId}`);
    return true;
  } catch (error) {
    console.error('Lỗi khi bật chia sẻ GPS Live:', error);
    return false;
  }
};

// 3. Stop Live GPS Tracking upon Checkout (RA CA)
export const stopLiveTracking = (userId?: string): void => {
  try {
    const targetId = userId || currentTrackingUserId;

    if (socket && socket.connected && targetId) {
      socket.emit('client:stop-tracking', { userId: targetId });
    }

    if (locationSubscription) {
      locationSubscription.remove();
      locationSubscription = null;
    }

    if (socket) {
      socket.disconnect();
      socket = null;
    }

    currentTrackingUserId = null;
    console.log(`🔴 Đã hủy chia sẻ vị trí GPS Live (Ra ca)`);
  } catch (error) {
    console.error('Lỗi khi hủy chia sẻ GPS Live:', error);
  }
};

export const getTrackingStatus = (): boolean => {
  return !!locationSubscription && !!currentTrackingUserId;
};
