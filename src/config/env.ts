/**
 * Application environment configuration variables.
 *
 * Sử dụng process.env.EXPO_PUBLIC_* để Metro tự động nhúng giá trị từ file .env.
 * Mỗi lần đổi .env, bạn chỉ cần chạy lại Expo bằng `npx expo start -c` (Clear Cache) là được.
 */

export const API_URL: string = (process.env.EXPO_PUBLIC_API_URL || 'https://serverqlkhohcm.daututh79.com/api').trim();

// Giờ mở màn hình báo cáo giữa ngày (mặc định: 11h = 11)
export const MID_DAY_REPORT_HOUR: number = Number(
  process.env.EXPO_PUBLIC_MID_DAY_REPORT_HOUR || 11
);

// Giờ & phút bắt đầu hiển thị cảnh báo "chưa gửi báo cáo cuối ngày" (mặc định: 17:30)
export const EOD_WARNING_HOUR: number = Number(
  process.env.EXPO_PUBLIC_EOD_WARNING_HOUR || 17
);
export const EOD_WARNING_MINUTE: number = Number(
  process.env.EXPO_PUBLIC_EOD_WARNING_MINUTE || 30
);

// Giờ & phút deadline: sau mốc này sẽ khóa nút Điểm danh cuối ngày (mặc định: 18:30)
export const EOD_DEADLINE_HOUR: number = Number(
  process.env.EXPO_PUBLIC_EOD_DEADLINE_HOUR || 18
);
export const EOD_DEADLINE_MINUTE: number = Number(
  process.env.EXPO_PUBLIC_EOD_DEADLINE_MINUTE || 30
);
