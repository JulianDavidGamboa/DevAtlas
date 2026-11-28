export const COPY_FEEDBACK_MS = 1800;

interface CopyButtonOptions {
  button: HTMLElement;
  /** Live region that reports the outcome to screen readers. */
  status: HTMLElement;
  getText(): string;
  /** A getter: the clipboard is missing outside secure contexts. */
  getClipboard(): Pick<Clipboard, 'writeText'>;
}

export function bindCopyButton({ button, status, getText, getClipboard }: CopyButtonOptions) {
  const label = button.textContent;
  let reset: ReturnType<typeof setTimeout> | undefined;

  const report = (text: string, announcement: string) => {
    button.textContent = text;
    status.textContent = announcement;
    clearTimeout(reset);
    reset = setTimeout(() => {
      button.textContent = label;
      status.textContent = '';
    }, COPY_FEEDBACK_MS);
  };

  button.addEventListener('click', async () => {
    try {
      await getClipboard().writeText(getText());
      report('Copiado', 'Código copiado');
    } catch {
      report('No se pudo copiar', 'No se pudo copiar. Selecciona el código y cópialo.');
    }
  });
}
