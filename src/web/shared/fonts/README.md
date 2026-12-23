# Fonts (theme G "Wuhou", theme H "Hongya" dashboard)
- Noto Sans Thai (variable), Noto Serif Thai 600: whole app.
- Noto Serif SC 700, only 蓉 武 侯 祠 洪 崖 洞 (seals / small tags).
- Mitr 600: dashboard history banner, cards and goal only (`admin.css`).
- Mitr 300/400/500: วังจิ๋ว ออฟฟิศ only (`src/web/palace/palace.css`).
- Ma Shan Zheng (`ma-shan-zheng-palace.woff2`), only the Chinese characters written in the palace. A new character
  in `src/web/palace` needs a new subset, or it falls back to a system font.

Subsets as served by Google Fonts (thai + latin). License: SIL Open Font License 1.1 (https://openfontlicense.org).
Bundled by Vite into /assets/ (cached by the browser / the field app's service worker); never loaded from Google at run time.
