import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import * as Localization from 'expo-localization';

const resources = {
  vi: {
    translation: {
      common: {
        no_data: 'Không có dữ liệu',
        error_occurred: 'Đã xảy ra lỗi',
        retry: 'Thử lại',
      },
      auth: {
        login_title: 'ĐĂNG NHẬP',
        login_subtitle: 'Hệ thống Quản lý Kho HCM',
        login_success: 'Đăng nhập thành công',
        login_failed: 'Đăng nhập thất bại',
        invalid_credentials: 'Sai tài khoản hoặc mật khẩu',
        email: 'Email',
        placeholder_email: 'Nhập email của bạn',
        password: 'Mật khẩu',
        placeholder_password: 'Nhập mật khẩu',
        login_button: 'Đăng Nhập',
        no_account: 'Chưa có tài khoản? ',
        register_now: 'Đăng ký ngay',
        register_title: 'ĐĂNG KÝ',
        register_subtitle: 'Tạo tài khoản quản lý kho mới',
        register_success: 'Đăng ký thành công',
        please_login: 'Vui lòng đăng nhập',
        register_failed: 'Đăng ký thất bại',
        registration_error: 'Đã xảy ra lỗi khi đăng ký',
        name: 'Họ và tên',
        placeholder_name: 'Nhập họ và tên',
        confirm_password: 'Xác nhận mật khẩu',
        placeholder_confirm_password: 'Nhập lại mật khẩu',
        has_account: 'Đã có tài khoản? ',
        login_now: 'Đăng nhập ngay',
      },
      tabs: {
        home: 'Trang chủ',
        inventory: 'Kho hàng',
        profile: 'Cá nhân',
      },
      home: {
        welcome: 'Chào mừng quay lại,',
        total_products: 'Tổng sản phẩm',
        low_stock: 'Sắp hết hàng',
        accuracy: 'Độ chính xác kiểm kho',
        pending_orders: 'Phiếu chờ duyệt',
        recent_activities: 'Hoạt động gần đây',
      },
      inventory: {
        qty: 'SL',
        location: 'Vị trí',
        search_placeholder: 'Tìm kiếm theo tên hoặc SKU...',
        no_items: 'Không tìm thấy sản phẩm nào',
      },
      profile: {
        settings: 'Cài đặt hệ thống',
        dark_mode: 'Chế độ tối',
        language: 'Ngôn ngữ',
        logout: 'Đăng xuất',
      },
    },
  },
  en: {
    translation: {
      common: {
        no_data: 'No Data',
        error_occurred: 'An error occurred',
        retry: 'Retry',
      },
      auth: {
        login_title: 'LOGIN',
        login_subtitle: 'HCM Warehouse Management System',
        login_success: 'Logged in successfully',
        login_failed: 'Login failed',
        invalid_credentials: 'Invalid email or password',
        email: 'Email',
        placeholder_email: 'Enter your email',
        password: 'Password',
        placeholder_password: 'Enter your password',
        login_button: 'Log In',
        no_account: "Don't have an account? ",
        register_now: 'Register now',
        register_title: 'REGISTER',
        register_subtitle: 'Create a new warehouse account',
        register_success: 'Registered successfully',
        please_login: 'Please login',
        register_failed: 'Registration failed',
        registration_error: 'Error during registration',
        name: 'Full Name',
        placeholder_name: 'Enter your full name',
        confirm_password: 'Confirm Password',
        placeholder_confirm_password: 'Confirm your password',
        has_account: 'Already have an account? ',
        login_now: 'Log in now',
      },
      tabs: {
        home: 'Home',
        inventory: 'Inventory',
        profile: 'Profile',
      },
      home: {
        welcome: 'Welcome back,',
        total_products: 'Total Products',
        low_stock: 'Low Stock',
        accuracy: 'Stock Count Accuracy',
        pending_orders: 'Pending Approvals',
        recent_activities: 'Recent Activities',
      },
      inventory: {
        qty: 'QTY',
        location: 'Location',
        search_placeholder: 'Search by name or SKU...',
        no_items: 'No products found',
      },
      profile: {
        settings: 'System Settings',
        dark_mode: 'Dark Mode',
        language: 'Language',
        logout: 'Log Out',
      },
    },
  },
};

// Detect user locale using expo-localization
const locales = Localization.getLocales();
const deviceLanguage = locales && locales[0] ? locales[0].languageCode : 'vi';

i18n
  .use(initReactI18next)
  .init({
    compatibilityJSON: 'v4',
    resources,
    lng: deviceLanguage || 'vi',
    fallbackLng: 'vi',
    interpolation: {
      escapeValue: false,
    },
  });

export default i18n;
