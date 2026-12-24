# Family Payment Circle (HomePay)

Vòng tròn chi tiêu gia đình: quản lý tiền chung, chia sẻ chi phí nội bộ và dạy con về tài chính trong một ứng dụng duy nhất.

> **Lưu ý pháp lý MVP:** Toàn bộ số dư, ví tiêu vặt, nạp mục tiêu và tất toán nợ trong phiên bản MVP là **số ghi sổ** (bookkeeping/ledger), không giữ hoặc chuyển tiền thật, phù hợp định hướng miễn trừ giấy phép trung gian thanh toán theo Nghị định 52/2024/NĐ-CP và Nghị định 436/2026/NĐ-CP.

## Kiến trúc Monorepo

- `packages/shared`: TypeScript types, enum vai trò RBAC (`OWNER`, `PARENT`, `MEMBER`, `CHILD`), danh mục chi tiêu tiếng Việt, bộ gợi ý danh mục và định dạng tiền tệ VNĐ.
- `apps/api`: Backend **NestJS + Prisma + PostgreSQL + Redis** (có fallback bộ nhớ khi chạy local không có Redis).
  - Xác thực JWT, kiểm tra đồng ý của cha mẹ đối với người dùng dưới 18 tuổi và xóa tài khoản/dữ liệu cá nhân (Luật 91/2025/QH15).
  - RBAC 3 tầng và **Chế độ Két sắt** cho `CHILD`.
  - Audit Log cho các thao tác trọng yếu (`CREATE_CIRCLE`, `CHANGE_ROLE`, `APPROVE_CHORE`, `SETTLE_IOU`, `DELETE_ACCOUNT`).
- `apps/mobile`: Ứng dụng di động **React Native (Expo + TypeScript)** cho iOS, Android và Web, có sẵn chế độ **Offline Demo** cho cả Phụ huynh và Trẻ em.

## Hướng dẫn cài đặt & chạy dự án

### 1. Cài dependencies
```bash
npm install
npm run build:shared
```

### 2. Chạy Backend + PostgreSQL + Redis bằng Docker Compose
```bash
cp .env.example .env
docker compose up -d --build
```
Sau khi database khởi động, seed dữ liệu gia đình mẫu (`Gia đình Minh & Lan`, mã mời `FPC-DEMO01`):
```bash
npm --workspace=@homepay/api run prisma:seed
```

### 3. Chạy phát triển Local
```bash
# Tạo Prisma Client & build API
npm --workspace=@homepay/api run prisma:generate
npm run build:api
npm run dev:api

# Chạy kiểm thử tự động API
npm run test:api

# Chạy ứng dụng di động Expo
npm run dev:mobile
```
