# NEXUS AI — v0.1.0

Gemini destekli kişisel masaüstü AI geliştirme alanı.

## Özellikler

- Electron + React + TypeScript masaüstü uygulaması
- Gemini API ile sohbet
- Gemini model seçimi
- Düzenlenebilir sistem talimatları
- Ayarların yerel cihazda saklanması
- Koyu arayüz

## Gereksinimler

- Node.js 20 veya üzeri
- Google AI Studio API anahtarı

## Kurulum

```bash
npm install
npm run dev
```

Uygulama açıldığında **Ayarlar** bölümüne Gemini API anahtarını gir ve kaydet.

## Derleme

```bash
npm run build
```

## Yol haritası

- **v0.1.0:** Masaüstü arayüzü, Gemini sohbeti, model seçimi, düzenlenebilir sistem talimatı
- **v0.2.0:** Agent mimarisi
- **v0.3.0:** Kod editörü, proje dosyaları ve terminal entegrasyonu
- **v0.4.0:** Kalıcı yerel hafıza ve kişiselleştirme
- **v1.0.0:** Tam kişisel AI geliştirme ortamı

> Not: Uygulama kendi sistem talimatlarını, araçlarını ve yerel izinlerini yönetir. Gemini API modelinin Google tarafından belirlenen politikalarını devre dışı bırakamaz.
