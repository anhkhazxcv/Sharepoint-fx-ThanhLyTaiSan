function copyWithExecCommand(text: string): boolean {
  const textArea: HTMLTextAreaElement = document.createElement('textarea');
  textArea.value = text;
  textArea.setAttribute('readonly', '');
  textArea.style.position = 'fixed';
  textArea.style.opacity = '0';
  document.body.appendChild(textArea);
  textArea.select();

  let isCopied: boolean = false;

  try {
    isCopied = document.execCommand('copy');
  } catch {
    isCopied = false;
  }

  document.body.removeChild(textArea);
  return isCopied;
}

export function copyText(text: string): Promise<boolean> {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    // Clipboard API có thể bị chặn khi chạy trong iframe (Teams), khi đó dùng cách cũ.
    return navigator.clipboard.writeText(text).then(
      (): boolean => true,
      (): boolean => copyWithExecCommand(text)
    );
  }

  return Promise.resolve(copyWithExecCommand(text));
}
