import React, { useState, useEffect } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Keyboard,
  TouchableWithoutFeedback,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import Toast from 'react-native-toast-message';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';

import BaseInput from '../../components/ui/BaseInput';
import BaseButton from '../../components/ui/BaseButton';
import BaseText from '../../components/ui/BaseText';
import { useAuth } from '../../hooks/useAuth';
import { useTheme } from '../../hooks/useTheme';
import { requestLocationPermissions } from '../../services/locationTracking';

const loginSchema = z.object({
  username: z.string().min(4, 'Tên đăng nhập hoặc Email tối thiểu phải từ 4 ký tự'),
  password: z.string().min(6, 'Mật khẩu phải từ 6 ký tự trở lên'),
});

type LoginFormData = z.infer<typeof loginSchema>;

export default function LoginScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { login, isLoading } = useAuth();
  const { colors } = useTheme();
  const [showPassword, setShowPassword] = useState(false);
  const [localLoading, setLocalLoading] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);

  const { control, handleSubmit, setValue, formState: { errors } } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      username: '',
      password: '',
    },
  });

  // Load saved credentials if Remember Me was checked previously
  useEffect(() => {
    const loadSavedCredentials = async () => {
      try {
        const savedRemember = await AsyncStorage.getItem('REMEMBER_ME');
        if (savedRemember === 'true') {
          setRememberMe(true);
          const savedUser = await AsyncStorage.getItem('SAVED_USERNAME');
          const savedPass = await AsyncStorage.getItem('SAVED_PASSWORD');
          if (savedUser) setValue('username', savedUser);
          if (savedPass) setValue('password', savedPass);
        }
      } catch (err) {
        console.warn('Lỗi đọc thông tin ghi nhớ mật khẩu:', err);
      }
    };
    loadSavedCredentials();
  }, [setValue]);

  const onSubmit = async (data: LoginFormData) => {
    setLocalLoading(true);
    try {
      // Handle Remember Me persistence
      if (rememberMe) {
        await AsyncStorage.multiSet([
          ['REMEMBER_ME', 'true'],
          ['SAVED_USERNAME', data.username],
          ['SAVED_PASSWORD', data.password],
        ]);
      } else {
        await AsyncStorage.multiRemove(['SAVED_USERNAME', 'SAVED_PASSWORD']);
        await AsyncStorage.setItem('REMEMBER_ME', 'false');
      }

      await login(data.username, data.password);
      requestLocationPermissions();
      Toast.show({
        type: 'success',
        text1: t('auth.login_success', 'Đăng nhập thành công'),
      });
      router.replace('/(tabs)/home');
    } catch (err: any) {
      Toast.show({
        type: 'error',
        text1: t('auth.login_failed', 'Đăng nhập thất bại'),
        text2: err.message || t('auth.invalid_credentials', 'Sai tài khoản hoặc mật khẩu'),
      });
      setLocalLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={[styles.container, { backgroundColor: colors.background }]}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContainer}
        keyboardShouldPersistTaps="handled"
      >
        <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
          <View style={styles.innerContainer}>
            {/* Header section with Logo and system title */}
            <View style={styles.header}>
              <Image
                source={require('../../assets/icons/logo.png')}
                style={styles.logo}
                resizeMode="contain"
              />
              <BaseText variant="h1" align="center" style={[styles.title, { color: colors.primary }]}>
                DMS + WMS T&H 79
              </BaseText>
              <BaseText variant="body" align="center" style={styles.subtitle}>
                Đăng nhập hệ thống
              </BaseText>
            </View>

            {/* Form Fields container */}
            <View style={styles.form}>
              {/* Username or Email field */}
              <Controller
                control={control}
                name="username"
                render={({ field: { onChange, onBlur, value } }) => (
                  <BaseInput
                    placeholder="Tên đăng nhập / Email"
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    error={errors.username?.message}
                    leftIconName="person-outline"
                    autoCapitalize="none"
                  />
                )}
              />

              {/* Password field */}
              <Controller
                control={control}
                name="password"
                render={({ field: { onChange, onBlur, value } }) => (
                  <BaseInput
                    placeholder="Mật khẩu"
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    error={errors.password?.message}
                    leftIconName="lock-closed-outline"
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    rightIcon={
                      <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
                        <Ionicons
                          name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                          size={20}
                          color={colors.textSecondary}
                        />
                      </TouchableOpacity>
                    }
                  />
                )}
              />

              {/* Options Row: Remember Me & Forgot Password */}
              <View style={styles.optionsRow}>
                <TouchableOpacity
                  style={styles.rememberMeContainer}
                  onPress={() => setRememberMe(!rememberMe)}
                  activeOpacity={0.7}
                >
                  <Ionicons
                    name={rememberMe ? 'checkbox' : 'square-outline'}
                    size={20}
                    color={rememberMe ? colors.primary : '#94A3B8'}
                    style={{ marginRight: 6 }}
                  />
                  <BaseText variant="caption" style={[styles.rememberMeText, { color: colors.text }]}>
                    Ghi nhớ mật khẩu
                  </BaseText>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.forgotPasswordContainer}
                  onPress={() => router.push('/(auth)/forgot-password')}
                >
                  <BaseText variant="caption" style={[styles.forgotPasswordText, { color: colors.primary, fontWeight: '700' }]}>
                    Quên mật khẩu?
                  </BaseText>
                </TouchableOpacity>
              </View>

              {/* Login Button */}
              <View style={styles.buttonContainer}>
                {localLoading ? (
                  <View style={[styles.loadingWrapper, { backgroundColor: colors.primary, borderRadius: 12 }]}>
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  </View>
                ) : (
                  <BaseButton
                    title="ĐĂNG NHẬP"
                    onPress={handleSubmit(onSubmit)}
                    type="contained"
                    style={[styles.loginBtn, { backgroundColor: colors.primary, borderRadius: 12 }]}
                  />
                )}
              </View>
            </View>
          </View>
        </TouchableWithoutFeedback>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContainer: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  innerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 28,
    paddingVertical: 40,
  },
  header: {
    alignItems: 'center',
    marginBottom: 36,
  },
  logo: {
    width: 220,
    height: 120,
    marginBottom: 16,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  subtitle: {
    fontSize: 15,
    marginTop: 4,
    color: '#666',
  },
  form: {
    width: '100%',
  },
  optionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
    marginBottom: 24,
    width: '100%',
  },
  rememberMeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
  },
  rememberMeText: {
    fontSize: 13,
    fontWeight: '500',
  },
  forgotPasswordContainer: {
    paddingVertical: 4,
  },
  forgotPasswordText: {
    fontSize: 13,
    fontWeight: '700',
  },
  buttonContainer: {
    width: '100%',
  },
  loginBtn: {
    height: 52,
    justifyContent: 'center',
  },
  loadingWrapper: {
    height: 52,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
