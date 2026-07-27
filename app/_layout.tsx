import React, { useEffect, useState } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';
import { useTheme } from '../hooks/useTheme';
import '../i18n'; // Import i18n configuration

import { useRouter } from 'expo-router';
import { useAuthStore } from '../store/auth.store';
import api from '../services/api';

// Vô hiệu hóa console logs khi chạy production để tăng tốc hiệu năng ứng dụng
if (!__DEV__) {
  console.log = () => {};
  console.error = () => {};
  console.warn = () => {};
  console.info = () => {};
  console.debug = () => {};
}

export default function RootLayout() {
  const { paperTheme } = useTheme();
  const router = useRouter();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const isLoading = useAuthStore((state) => state.isLoading);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    if (isMounted && !isLoading && !isAuthenticated) {
      const timer = setTimeout(() => {
        router.replace('/(auth)/login');
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [isMounted, isAuthenticated, isLoading]);

  // Kiểm tra phiên định kỳ mỗi 5 giây để phát hiện đăng xuất chéo thiết bị thời gian thực
  useEffect(() => {
    if (isMounted && isAuthenticated && !isLoading) {
      const interval = setInterval(async () => {
        try {
          await api.get('/auth/me');
        } catch (error) {
          // Lỗi 401 sẽ được tự động xử lý bởi Axios Interceptor trong api.ts
        }
      }, 5000);
      return () => clearInterval(interval);
    }
  }, [isMounted, isAuthenticated, isLoading]);

  return (
    <SafeAreaProvider>
      <PaperProvider theme={paperTheme}>
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="index" />
          <Stack.Screen name="(auth)" />
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="inventory" options={{ headerShown: false }} />
          <Stack.Screen name="profile" options={{ headerShown: false }} />
          <Stack.Screen name="create-order" options={{ headerShown: false }} />
          <Stack.Screen name="barcode-scan" options={{ headerShown: false }} />
          <Stack.Screen name="transfers/index" options={{ headerShown: false }} />
          <Stack.Screen name="transfers/[id]" options={{ headerShown: false }} />
          <Stack.Screen name="transfers/create" options={{ headerShown: false }} />
        </Stack>
        <Toast />
      </PaperProvider>
    </SafeAreaProvider>
  );
}
