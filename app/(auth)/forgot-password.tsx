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
import Toast from 'react-native-toast-message';
import { Ionicons } from '@expo/vector-icons';

import BaseInput from '../../components/ui/BaseInput';
import BaseButton from '../../components/ui/BaseButton';
import BaseText from '../../components/ui/BaseText';
import { useTheme } from '../../hooks/useTheme';
import { forgotPasswordRequest, resetPasswordRequest } from '../../services/auth.service';

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const { colors, spacing } = useTheme();

  // Navigation / Steps
  // step 1: Enter email
  // step 2: Enter OTP & New Password
  const [step, setStep] = useState<1 | 2>(1);
  const [loading, setLoading] = useState(false);

  // Form states
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Password visibility
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Errors
  const [emailError, setEmailError] = useState('');
  const [otpError, setOtpError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [confirmPasswordError, setConfirmPasswordError] = useState('');

  // Timer for Resend OTP
  const [countdown, setCountdown] = useState(0);

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (countdown > 0) {
      timer = setTimeout(() => setCountdown(countdown - 1), 1000);
    }
    return () => clearTimeout(timer);
  }, [countdown]);

  const validateEmail = () => {
    if (!email) {
      setEmailError('Vui lòng nhập địa chỉ email');
      return false;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      setEmailError('Định dạng email không hợp lệ');
      return false;
    }
    setEmailError('');
    return true;
  };

  const validateResetForm = () => {
    let isValid = true;

    if (!otp || otp.trim().length !== 6) {
      setOtpError('Mã OTP phải có 6 chữ số');
      isValid = false;
    } else {
      setOtpError('');
    }

    if (!newPassword) {
      setPasswordError('Vui lòng nhập mật khẩu mới');
      isValid = false;
    } else if (newPassword.length < 6) {
      setPasswordError('Mật khẩu mới phải từ 6 ký tự trở lên');
      isValid = false;
    } else {
      setPasswordError('');
    }

    if (!confirmPassword) {
      setConfirmPasswordError('Vui lòng xác nhận mật khẩu mới');
      isValid = false;
    } else if (newPassword !== confirmPassword) {
      setConfirmPasswordError('Mật khẩu xác nhận không khớp');
      isValid = false;
    } else {
      setConfirmPasswordError('');
    }

    return isValid;
  };

  // Step 1: Send OTP request
  const handleSendOTP = async () => {
    if (!validateEmail()) return;

    setLoading(true);
    try {
      const msg = await forgotPasswordRequest(email.trim());
      Toast.show({
        type: 'success',
        text1: 'Đã gửi mã OTP!',
        text2: msg,
      });
      setStep(2);
      setCountdown(60); // 60s cooldown for resending
    } catch (err: any) {
      Toast.show({
        type: 'error',
        text1: 'Gửi OTP thất bại',
        text2: err.message || 'Email không tồn tại hoặc lỗi kết nối',
      });
    } finally {
      setLoading(false);
    }
  };

  // Step 2: Reset Password request
  const handleResetPassword = async () => {
    if (!validateResetForm()) return;

    setLoading(true);
    try {
      const msg = await resetPasswordRequest(email.trim(), otp.trim(), newPassword);
      Toast.show({
        type: 'success',
        text1: 'Thành công!',
        text2: msg,
      });
      // Navigate to Login after success
      setTimeout(() => {
        router.replace('/(auth)/login');
      }, 1000);
    } catch (err: any) {
      Toast.show({
        type: 'error',
        text1: 'Đặt lại mật khẩu thất bại',
        text2: err.message || 'Mã OTP không đúng hoặc đã hết hạn',
      });
    } finally {
      setLoading(false);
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

              <BaseText variant="body" align="center" style={styles.subtitle}>
                {step === 1 ? 'Khôi phục mật khẩu tài khoản' : 'Xác nhận mã OTP & Thiết lập mật khẩu mới'}
              </BaseText>
            </View>

            {/* Form Fields container */}
            <View style={styles.form}>
              {step === 1 ? (
                // Step 1: Input Email
                <View>
                  <BaseInput
                    placeholder="Nhập Email đăng ký tài khoản"
                    value={email}
                    onChangeText={(val) => {
                      setEmail(val);
                      if (emailError) setEmailError('');
                    }}
                    error={emailError}
                    leftIconName="mail-outline"
                    autoCapitalize="none"
                    keyboardType="email-address"
                  />

                  <View style={styles.buttonContainer}>
                    {loading ? (
                      <View style={[styles.loadingWrapper, { backgroundColor: colors.primary, borderRadius: 12 }]}>
                        <ActivityIndicator color="#FFFFFF" size="small" />
                      </View>
                    ) : (
                      <BaseButton
                        title="GỬI MÃ XÁC THỰC"
                        onPress={handleSendOTP}
                        type="contained"
                        style={{ backgroundColor: colors.primary, borderRadius: 12 }}
                      />
                    )}
                  </View>
                </View>
              ) : (
                // Step 2: Input OTP + New Password
                <View>
                  <BaseText variant="caption" style={{ color: colors.textSecondary, marginBottom: spacing.md }}>
                    Mã xác thực đã được gửi tới: <BaseText variant="body" style={{ fontWeight: '700', color: colors.primary }}>{email}</BaseText>
                  </BaseText>

                  <BaseInput
                    placeholder="Nhập mã OTP 6 chữ số"
                    value={otp}
                    onChangeText={(val) => {
                      setOtp(val.replace(/[^0-9]/g, ''));
                      if (otpError) setOtpError('');
                    }}
                    error={otpError}
                    leftIconName="key-outline"
                    keyboardType="number-pad"
                    maxLength={6}
                  />

                  <BaseInput
                    placeholder="Mật khẩu mới (tối thiểu 6 ký tự)"
                    value={newPassword}
                    onChangeText={(val) => {
                      setNewPassword(val);
                      if (passwordError) setPasswordError('');
                    }}
                    error={passwordError}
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

                  <BaseInput
                    placeholder="Xác nhận lại mật khẩu mới"
                    value={confirmPassword}
                    onChangeText={(val) => {
                      setConfirmPassword(val);
                      if (confirmPasswordError) setConfirmPasswordError('');
                    }}
                    error={confirmPasswordError}
                    leftIconName="checkmark-done-outline"
                    secureTextEntry={!showConfirmPassword}
                    autoCapitalize="none"
                    rightIcon={
                      <TouchableOpacity onPress={() => setShowConfirmPassword(!showConfirmPassword)}>
                        <Ionicons
                          name={showConfirmPassword ? 'eye-off-outline' : 'eye-outline'}
                          size={20}
                          color={colors.textSecondary}
                        />
                      </TouchableOpacity>
                    }
                  />

                  {/* Resend button with countdown */}
                  <View style={styles.resendContainer}>
                    {countdown > 0 ? (
                      <BaseText variant="caption" style={{ color: colors.textSecondary }}>
                        Gửi lại mã sau <BaseText variant="caption" style={{ fontWeight: '700', color: colors.primary }}>{countdown}s</BaseText>
                      </BaseText>
                    ) : (
                      <TouchableOpacity onPress={handleSendOTP} disabled={loading}>
                        <BaseText variant="caption" style={{ fontWeight: '700', color: colors.primary }}>
                          Gửi lại mã OTP qua Email
                        </BaseText>
                      </TouchableOpacity>
                    )}
                  </View>

                  <View style={styles.buttonContainer}>
                    {loading ? (
                      <View style={[styles.loadingWrapper, { backgroundColor: colors.primary, borderRadius: 12 }]}>
                        <ActivityIndicator color="#FFFFFF" size="small" />
                      </View>
                    ) : (
                      <BaseButton
                        title="XÁC NHẬN & ĐỔI MẬT KHẨU"
                        onPress={handleResetPassword}
                        type="contained"
                        style={{ backgroundColor: colors.primary, borderRadius: 12 }}
                      />
                    )}
                  </View>
                </View>
              )}

              {/* Back to login option */}
              <TouchableOpacity
                style={styles.backToLoginContainer}
                onPress={() => {
                  if (step === 2) {
                    setStep(1); // Go back to email entry first
                  } else {
                    router.back();
                  }
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Ionicons name="arrow-back-outline" size={16} color={colors.primary} />
                  <BaseText variant="caption" style={[styles.backToLoginText, { color: colors.primary }]}>
                    Quay lại màn hình đăng nhập
                  </BaseText>
                </View>
              </TouchableOpacity>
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
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  subtitle: {
    fontSize: 14,
    marginTop: 6,
    color: '#666',
    textAlign: 'center',
    paddingHorizontal: 12,
  },
  form: {
    width: '100%',
  },
  resendContainer: {
    alignItems: 'flex-end',
    marginBottom: 20,
    marginTop: -4,
  },
  backToLoginContainer: {
    alignSelf: 'center',
    marginTop: 24,
    paddingVertical: 8,
  },
  backToLoginText: {
    fontWeight: '700',
  },
  buttonContainer: {
    width: '100%',
    marginTop: 8,
  },
  loadingWrapper: {
    height: 52,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
