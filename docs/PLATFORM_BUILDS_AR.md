# حزم Nexa Chat: Android وWindows وKali Linux

## البنية المعتمدة

يستمر تطبيق Expo في خدمة Android. لسطح المكتب، يُصدَّر إصدار الويب من الواجهة نفسها إلى مجلد `desktop/renderer` ثم يُغلف داخل Electron. يدعم Electron Windows وLinux، ويستخدم البناء حزمة NSIS لويندوز وحزمتي DEB وAppImage للينكس. [1] [2]

| النظام | ملف التوزيع | مكان البناء الموصى به |
| --- | --- | --- |
| Android | APK للاختبار الداخلي أو AAB للمتجر | خدمة بناء Android المُدارة من واجهة المشروع |
| Windows x64 | حزمة محمولة تتضمن `Nexa Chat.exe` أو مثبت NSIS | جهاز أو مسار بناء Windows |
| Kali Linux x64 | `Nexa-Chat-*.deb` و`Nexa-Chat-*.AppImage` | Kali أو توزيعة Debian/Ubuntu x64 |

## متغيرات بيئة سطح المكتب

قبل تصدير سطح المكتب، اضبط عنوان الخادم المنشور وبيانات OAuth الخاصة ببيئتك. لا تضع أسرار الخادم في متغيرات `EXPO_PUBLIC_*` لأنها تُضمّن في العميل.

```bash
export EXPO_PUBLIC_API_BASE_URL="https://api.example.com"
export EXPO_PUBLIC_OAUTH_PORTAL_URL="https://auth.example.com"
export EXPO_PUBLIC_OAUTH_SERVER_URL="https://auth.example.com"
export EXPO_PUBLIC_APP_ID="nexa-chat"
```

## Windows

تحتوي عملية التسليم الحالية على حزمة Windows محمولة: فك ضغط `Nexa-Chat-Windows-x64-Portable.zip` ثم شغّل `win-unpacked/Nexa Chat.exe`. لا تحتاج الحزمة المحمولة إلى صلاحية مسؤول للتثبيت. للحصول على مثبت NSIS موقّع، نفّذ البناء التالي على Windows بعد إضافة شهادة توقيع الكود.

نفّذ الأوامر على Windows x64 مع Node.js 22.12 أو أحدث:

```powershell
corepack enable
pnpm install --frozen-lockfile
npx expo export --platform web --output-dir desktop/renderer
npm --prefix desktop install --no-audit --no-fund
npm --prefix desktop run build:win
```

ستجد مثبت NSIS داخل `desktop/release/`. وقّع ملف `.exe` بشهادة توقيع كود قبل توزيعه للعامة.

> قبل النشر العام، عدّل حقلَي `homepage` و`author` في `desktop/package.json` إلى بيانات جهة الإصدار الحقيقية. تُستخدم القيم الافتراضية الحالية لإكمال بناء حزم التطوير فقط.

## Kali Linux

نفّذ الأوامر على Kali Linux x64:

```bash
corepack enable
pnpm install --frozen-lockfile
npx expo export --platform web --output-dir desktop/renderer
npm --prefix desktop install --no-audit --no-fund
npm --prefix desktop run build:linux
```

التثبيت من DEB:

```bash
sudo apt install ./desktop/release/Nexa-Chat-*.deb
```

أو تشغيل AppImage:

```bash
chmod +x desktop/release/Nexa-Chat-*.AppImage
./desktop/release/Nexa-Chat-*.AppImage
```

## Android

ملف `eas.json` يوفر ملف APK للتجربة الداخلية وAAB للنشر. أنشئ نقطة حفظ للتطبيق ثم استخدم زر **Publish** في واجهة المشروع لإنشاء حزمة Android؛ لا تبنِ APK يدويًا داخل بيئة التطوير. توصي Expo بحزمة AAB للنشر في المتجر، بينما APK مناسب للتثبيت الداخلي. [3]

## اختبار ما قبل التوزيع

نفّذ `pnpm test && pnpm check && pnpm lint`، ثم اختبر على جهازين لكل منصة: تسجيل الدخول، الرسائل المشفّرة، الإشعارات، المرفقات، إيصالات القراءة، والرسائل ذاتية الاختفاء. يجب أن يكون خادم API والقناة الفورية متاحين عبر HTTPS دائم قبل استخدام عملاء سطح المكتب أو Android خارج التطوير.

## مراجع

[1]: https://www.electronjs.org/ "Electron الرسمي"
[2]: https://www.electron.build/docs/cli "Electron Builder CLI"
[3]: https://docs.expo.dev/deploy/build-project/ "Expo: Production builds"
