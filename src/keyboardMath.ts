/**
 * Compute remaining keyboard overlap that JS layout needs to lift above the soft keyboard.
 */
export function calcKeyboardOverlap({
  idleBottom,
  currentBottom,
  keyboardHeight,
  keyboardScreenY,
}: {
  idleBottom: number;
  currentBottom: number;
  keyboardHeight: number;
  keyboardScreenY: number;
}): number {
  if (!Number.isFinite(keyboardHeight) || keyboardHeight <= 0) return 0;
  if (currentBottom <= 0) return Math.max(0, Math.round(keyboardHeight));
  // Keyboard lies strictly below this window (e.g. app in top half of split screen).
  if (keyboardScreenY > currentBottom + 8) return 0;
  const osShrank =
    idleBottom > 0 ? Math.max(0, idleBottom - currentBottom) : 0;
  const byHeight = Math.max(0, Math.round(keyboardHeight - osShrank));
  const byScreenY =
    keyboardScreenY > 0
      ? Math.max(0, Math.round(currentBottom - keyboardScreenY))
      : byHeight;
  return Math.max(byScreenY, byHeight);
}
