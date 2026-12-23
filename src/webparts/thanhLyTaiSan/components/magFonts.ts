const MAG_FONT_URL: string =
  'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300;400;500;600;700;800&display=swap';

export const MAG_FONT_FAMILY: string = "'Plus Jakarta Sans', sans-serif";

/** Nạp font dùng chung MAG một lần, kể cả khi trang có nhiều web part (DESIGN_UI §3.1). */
export function ensureMagFontsLoaded(): void {
  if (typeof document === 'undefined' || document.querySelector('link[data-mag-font="plus-jakarta-sans"]')) {
    return;
  }

  const linkElement: HTMLLinkElement = document.createElement('link');
  linkElement.rel = 'stylesheet';
  linkElement.href = MAG_FONT_URL;
  linkElement.setAttribute('data-mag-font', 'plus-jakarta-sans');
  document.head.appendChild(linkElement);
}

ensureMagFontsLoaded();
