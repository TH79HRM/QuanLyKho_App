import React from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import Toast from 'react-native-toast-message';

import BaseInput from '../../components/ui/BaseInput';
import BaseButton from '../../components/ui/BaseButton';
import BaseText from '../../components/ui/BaseText';
import { useAuth } from '../../hooks/useAuth';
import { useTheme } from '../../hooks/useTheme';
import { theme } from '../../theme';

const registerSchema = z.object({
  name: z.string().min(2, 'Tên tối thiểu 2 ký tự / Name must be at least 2 characters'),
  email: z.string().email('Email không hợp lệ / Invalid email'),
  password: z.string().min(6, 'Mật khẩu tối thiểu 6 ký tự / Password must be at least 6 characters'),
  confirmPassword: z.string().min(6, 'Xác nhận mật khẩu tối thiểu 6 ký tự'),
}).refine((data) => data.password === data.confirmPassword, {
  message: "Mật khẩu xác nhận không khớp / Passwords do not match",
  path: ["confirmPassword"],
});

type RegisterFormData = z.infer<typeof registerSchema>;

export default function RegisterScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { registerUser, isLoading } = useAuth();
  const { colors } = useTheme();

  const { control, handleSubmit, formState: { errors } } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: '',
      email: '',
      password: '',
      confirmPassword: '',
    },
  });

  const onSubmit = async (data: RegisterFormData) => {
    try {
      await registerUser(data.name, data.email, data.password);
      Toast.show({
        type: 'success',
        text1: t('auth.register_success', 'Đăng ký thành công'),
        text2: t('auth.please_login', 'Vui lòng đăng nhập'),
      });
      router.replace('/(auth)/login');
    } catch (err: any) {
      Toast.show({
        type: 'error',
        text1: t('auth.register_failed', 'Đăng ký thất bại'),
        text2: err.message || t('auth.registration_error', 'Đã xảy ra lỗi khi đăng ký'),
      });
    }
  };

  return (
    <ScrollView contentContainerStyle={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <BaseText variant="h1" align="center" style={[styles.title, { color: colors.primary }]}>
          {t('auth.register_title', 'ĐĂNG KÝ')}
        </BaseText>
        <BaseText variant="body" align="center" color="textSecondary">
          {t('auth.register_subtitle', 'Tạo tài khoản quản lý kho mới')}
        </BaseText>
      </View>

      <View style={styles.form}>
        <Controller
          control={control}
          name="name"
          render={({ field: { onChange, onBlur, value } }) => (
            <BaseInput
              label={t('auth.name', 'Họ và tên')}
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={errors.name?.message}
              placeholder={t('auth.placeholder_name', 'Nhập họ và tên')}
            />
          )}
        />

        <Controller
          control={control}
          name="email"
          render={({ field: { onChange, onBlur, value } }) => (
            <BaseInput
              label={t('auth.email', 'Email')}
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={errors.email?.message}
              keyboardType="email-address"
              autoCapitalize="none"
              placeholder={t('auth.placeholder_email', 'Nhập email')}
            />
          )}
        />

        <Controller
          control={control}
          name="password"
          render={({ field: { onChange, onBlur, value } }) => (
            <BaseInput
              label={t('auth.password', 'Mật khẩu')}
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={errors.password?.message}
              secureTextEntry
              autoCapitalize="none"
              placeholder={t('auth.placeholder_password', 'Nhập mật khẩu')}
            />
          )}
        />

        <Controller
          control={control}
          name="confirmPassword"
          render={({ field: { onChange, onBlur, value } }) => (
            <BaseInput
              label={t('auth.confirm_password', 'Xác nhận mật khẩu')}
              value={value}
              onChangeText={onChange}
              onBlur={onBlur}
              error={errors.confirmPassword?.message}
              secureTextEntry
              autoCapitalize="none"
              placeholder={t('auth.placeholder_confirm_password', 'Nhập lại mật khẩu')}
            />
          )}
        />

        <BaseButton
          title={t('auth.register_button', 'Đăng Ký')}
          onPress={handleSubmit(onSubmit)}
          loading={isLoading}
          style={styles.button}
        />

        <View style={styles.footer}>
          <BaseText variant="body" color="textSecondary">
            {t('auth.has_account', 'Đã có tài khoản? ')}
          </BaseText>
          <BaseButton
            title={t('auth.login_now', 'Đăng nhập ngay')}
            onPress={() => router.push('/(auth)/login')}
            type="text"
          />
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: theme.spacing.lg,
    justifyContent: 'center',
  },
  header: {
    marginBottom: theme.spacing.xl,
  },
  title: {
    marginBottom: theme.spacing.xs,
  },
  form: {
    width: '100%',
  },
  button: {
    marginTop: theme.spacing.md,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: theme.spacing.lg,
  },
});
