# حزمة Nexa Chat الموحدة

## المحتويات

| المسار | المحتوى | كيفية الاستخدام |
| --- | --- | --- |
| `Source/Nexa-Chat-Project-Updated.zip` | الشفرة الكاملة الحالية والاختبارات والترحيلات وملفات الإعداد | فك الضغط ثم ابدأ بملف `INSTALL_AND_RUN_AR.md`. |
| `Windows/Nexa-Chat-Windows-x64-Portable-Updated.zip` | عميل Windows x64 المحمول المبني من الواجهة الحالية | فك الضغط ثم شغّل `win-unpacked/Nexa Chat.exe`. |
| `Kali-Linux/Nexa-Chat-Kali-Linux-amd64-Updated.deb` | مثبت Debian/Kali x64 المبني من الواجهة الحالية | نفّذ `sudo apt install ./Nexa-Chat-Kali-Linux-amd64-Updated.deb`. |
| `Kali-Linux/Nexa-Chat-Kali-Linux-x64-Updated.AppImage` | عميل Linux محمول مبني من الواجهة الحالية | نفّذ `chmod +x ...AppImage` ثم شغّله. |

## Android

يحوي المشروع `eas.json` وملفات إعداد Android. لإنشاء APK للتجربة أو AAB للنشر، افتح المشروع في واجهة الإدارة واضغط زر **Publish**. لا تحتوي الحزمة على APK مولّد يدويًا.

## قبل التشغيل خارج التطوير

يجب ضبط `EXPO_PUBLIC_API_BASE_URL` وبيانات OAuth لتشير إلى خادم Nexa منشور عبر HTTPS، وتشغيل القناة الفورية ضمن استضافة دائمة. راجع `INSTALL_AND_RUN_AR.md` و`docs/PLATFORM_BUILDS_AR.md` داخل حزمة المصدر للتفاصيل الكاملة ومتطلبات الأمان.
