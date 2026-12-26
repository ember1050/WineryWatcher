const fields = 'input:not([type="hidden"]):not(:disabled), select:not(:disabled), textarea:not(:disabled)'

/**
 * On a computer, puts focus in the first field inside root so typing can
 * start at once. A phone keeps focus where it is, so the keyboard doesn't
 * jump up over the form.
 */
export function focusFirstField(root: HTMLElement | null, options?: FocusOptions) {
  if (!root || !window.matchMedia('(pointer: fine)').matches) return
  root.querySelector<HTMLElement>(fields)?.focus(options)
}

/** Opens a dialog as a modal, with focus in its first field on a computer. */
export function openModal(dialog: HTMLDialogElement | null) {
  if (!dialog || dialog.open) return
  dialog.showModal()
  focusFirstField(dialog)
}
