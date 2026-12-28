# راهنمای نصب SangerVision

[English](INSTALL.md) · [صفحهٔ دریافت آخرین نسخه در GitHub](https://github.com/HamzehSalmani/SangerVision/releases/latest)

نسخهٔ مک برای تراشه‌های Apple Silicon و نسخهٔ ویندوز برای x64 است. برنامه پس از اجرا در مرورگر پیش‌فرض و در آدرس `http://127.0.0.1:8742/` باز می‌شود. [اجرای نسخهٔ متن‌باز از سورس](../README.md#run-from-source)

## بررسی فایل قبل از نصب

بسته و فایل `SHA256SUMS.txt` را از **همان نسخه** در [صفحهٔ رسمی GitHub](https://github.com/HamzehSalmani/SangerVision/releases/latest) دانلود کنید. خروجی دستور زیر را با هش نوشته‌شده کنار نام همان فایل مقایسه کنید.

**مک**، در Terminal:

```sh
cd ~/Downloads
shasum -a 256 SangerVision-macOS-arm64.zip
```

**ویندوز**، در PowerShell:

```powershell
Get-FileHash "$env:USERPROFILE\Downloads\SangerVision-Setup-x64.exe" -Algorithm SHA256
```

هش یکسان نشان می‌دهد فایل دانلودشده با فایل همان انتشار مطابقت دارد. اگر یکی نبود، فایل را کنار بگذارید و آن را دوباره از GitHub دریافت کنید.

## نصب روی مک

1. فایل ZIP را باز کنید، **SangerVision.app** را به **Applications** منتقل کنید و روی برنامه دوبار بزنید.
1. اگر مک اعلام کرد ناشر یا برنامه را نمی‌تواند تأیید کند، پنجرهٔ هشدار را ببندید. این بسته گواهی **Apple Developer ID** و تأیید **Notarization** اپل ندارد.
1. اگر هش فایل درست است و به منبع آن اعتماد دارید، در **System Settings → Privacy & Security** به پیام مربوط به SangerVision بروید.
1. اگر **Open Anyway** برای همین برنامه نمایش داده شد، آن را انتخاب کنید و با **Open** تأیید کنید. برنامه در مرورگر باز می‌شود.

اگر پیام شناسایی بدافزار می‌بینید یا مک تحت مدیریت سازمان نصب را مسدود کرده، ادامه ندهید و با مدیر سیستم تماس بگیرید. [راهنمای تصویری رسمی اپل](https://support.apple.com/en-us/102445)

## نصب روی ویندوز

1. فایل تأییدشدهٔ `SangerVision-Setup-x64.exe` را باز کنید. نصب‌کننده برای حساب فعلی ویندوز است و ساخت میان‌بر دسکتاپ اختیاری است.
1. نصب‌کننده امضای ناشر ندارد. اگر **Microsoft Defender SmartScreen** پیام **Windows protected your PC** یا ناشناخته بودن ناشر را نشان داد، **More info** را بزنید و نام فایل را بررسی کنید. اگر نام فایل درست است، هش مطابقت دارد و به منبع اعتماد دارید، در صورت نمایش **Run anyway** می‌توانید آن را انتخاب کنید.
1. در نصب‌کننده روی **Install** و سپس **Finish** بزنید. برای دفعات بعد از منوی **Start** برنامهٔ **SangerVision** را باز کنید.

اگر پیام شناسایی بدافزار می‌بینید، دستگاه تحت مدیریت سازمان است یا **Smart App Control** اجازهٔ ادامه نمی‌دهد، با مدیر سیستم تماس بگیرید. [راهنمای مایکروسافت برای SmartScreen](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation) · [سؤالات متداول Smart App Control](https://support.microsoft.com/en-gb/windows/security/threat-malware-protection/smart-app-control-frequently-asked-questions)

بستهٔ ZIP ویندوز برای روش قدیمی `Install.cmd` هم موجود است. هش خود ZIP را بررسی کنید، تمام فایل‌ها را استخراج کنید و `Install.cmd` را از همان پوشه اجرا کنید.

## اولین اجرا

تور آموزشی نحوهٔ باز کردن فایل و انتخاب مرجع را نشان می‌دهد و بعد از باز کردن خوانش، در کروماتوگرام ادامه پیدا می‌کند. اگر تور را رد کردید، از **تنظیمات ← نمایش دوبارهٔ تور آموزشی** می‌توانید آن را باز کنید. [بررسی اولین خوانش](../README.fa.md#بررسی-اولین-خوانش)

## به‌روزرسانی و حذف

- **به‌روزرسانی** · کار را ذخیره کنید و برنامه و سرویس پس‌زمینهٔ فعلی را ببندید. در مک برنامهٔ جدید را جایگزین کنید. در ویندوز، حتی اگر قبلاً با `Install.cmd` نصب کرده‌اید، نصب‌کنندهٔ تازه را در همان حساب ویندوز اجرا کنید.
- **حذف** · در مک برنامه را از **Applications** حذف کنید. در ویندوز از **Settings → Apps → Installed apps** استفاده کنید.
- **پشتیبان‌گیری** · اطلاعات کاربر و مرجع‌ها در مک در `~/Library/Application Support/SangerVision` و در ویندوز در `%LOCALAPPDATA%\SangerVision` قرار دارند. قبل از به‌روزرسانی از این پوشه نسخهٔ پشتیبان بگیرید.
