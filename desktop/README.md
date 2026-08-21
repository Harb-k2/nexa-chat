# Nexa Chat Desktop

هذا العميل هو غلاف Electron آمن لنسخة Nexa Chat المصدّرة للويب. لا يتيح Node.js داخل واجهة التطبيق، ويستخدم `contextIsolation` و`preload` محدودًا.

## تطوير

```bash
cd ..
npm --prefix desktop install --no-audit --no-fund
npx expo export --platform web --output-dir desktop/renderer
npm --prefix desktop run dev
```

اضبط `EXPO_PUBLIC_API_BASE_URL` وبيانات OAuth قبل تصدير الواجهة لكي يتصل العميل بخادم Nexa المنشور عبر HTTPS.
