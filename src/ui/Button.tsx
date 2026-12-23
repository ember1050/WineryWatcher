import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type CSSProperties } from 'react'
import { strings } from '../strings'
import styles from './Button.module.css'
import { cx } from './cx'
import { Icon, type IconName } from './ui'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost'
  /** Small buttons sit in list rows. */
  size?: 'regular' | 'small'
  icon?: IconName
  /**
   * Why the button can't be used yet, instead of disabled. It's greyed out and
   * shows this above it, toward the roomier side of the screen: while hovered,
   * and after a click, tap, or focus until a tap elsewhere or Escape.
   */
  unavailable?: string
}

/** Every button in the app. It is type="button" unless told to submit. */
export function Button({
  className,
  children,
  icon,
  size = 'regular',
  type = 'button',
  unavailable,
  variant = 'secondary',
  ...rest
}: ButtonProps) {
  const props = {
    ...rest,
    children: (
      <>
        {icon && <Icon name={icon} size={size === 'small' ? 13 : 15} />}
        {children}
      </>
    ),
    className: cx(styles.button, styles[variant], size === 'small' && styles.small, className),
    type,
  }
  return unavailable ? <UnavailableButton {...props} reason={unavailable} /> : <button {...props} />
}

/** A greyed-out button that says why it can't be used, rather than doing nothing. */
function UnavailableButton({ reason, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { reason: string }) {
  const tipId = useId()
  const ref = useRef<HTMLSpanElement>(null)
  // A click, tap, or focus pins the note, so it doesn't depend on where a mouse happens to rest.
  const [hovered, setHovered] = useState(false)
  const [pinned, setPinned] = useState(false)
  const shown = hovered || pinned
  // A button on the left half of the screen opens its note to the right, so it isn't cut off; the
  // note wraps to the space on that side, less a margin, when that's narrower than it.
  const [toRight, setToRight] = useState(false)
  const [room, setRoom] = useState<number>()
  const show = (pin: boolean) => {
    const box = ref.current?.getBoundingClientRect()
    const right = box ? box.left + box.width / 2 < window.innerWidth / 2 : false
    setToRight(right)
    setRoom(box && Math.floor((right ? window.innerWidth - box.left : box.right) - 16))
    if (pin) setPinned(true)
    else setHovered(true)
  }
  // A tap elsewhere or Escape puts the note away.
  useEffect(() => {
    if (!shown) return
    const hide = () => {
      setHovered(false)
      setPinned(false)
    }
    const hideOutside = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) hide()
    }
    const hideOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') hide()
    }
    document.addEventListener('pointerdown', hideOutside)
    document.addEventListener('keydown', hideOnEscape)
    return () => {
      document.removeEventListener('pointerdown', hideOutside)
      document.removeEventListener('keydown', hideOnEscape)
    }
  }, [shown])
  return (
    <span className={styles.unavailable} onMouseEnter={() => show(false)} onMouseLeave={() => setHovered(false)} ref={ref}>
      <button
        {...props}
        aria-describedby={tipId}
        aria-disabled="true"
        onBlur={() => setPinned(false)}
        onClick={() => show(true)}
        onFocus={() => show(true)}
        type="button"
      />
      <span
        className={cx(styles.tip, toRight && styles.toRight)}
        hidden={!shown}
        id={tipId}
        role="tooltip"
        style={room ? ({ '--tip-room': `${room}px` } as CSSProperties) : undefined}
      >
        {reason}
      </span>
    </span>
  )
}

/**
 * A button that is just an icon, named on hover and to screen readers. Other
 * button attributes pass through, such as aria-pressed for an on/off tool, or
 * what a popup's button needs; `title` can say more than the name.
 */
export function IconButton({
  className,
  icon,
  label,
  title,
  ...rest
}: { icon: IconName; label: string } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'>) {
  return (
    <Button
      {...rest}
      aria-label={label}
      className={cx(styles.iconOnly, className)}
      icon={icon}
      size="small"
      title={title ?? label}
      variant="ghost"
    />
  )
}

/** Opens an item's form: a pencil, named on hover and to screen readers. */
export function EditButton({ name, onClick }: { name: string; onClick: () => void }) {
  const label = strings.common.editItem(name)
  return (
    <Button
      aria-label={label}
      className={styles.iconOnly}
      icon="pencil"
      onClick={onClick}
      size="small"
      title={label}
      variant="ghost"
    />
  )
}

/**
 * Switches an item between in use and not: an open eye while in use, struck
 * through while not. Its name, on hover and to screen readers, says what a
 * click does.
 */
export function ActiveToggle({ active, name, onToggle }: { active: boolean; name: string; onToggle: () => void }) {
  const label = active ? strings.common.hideItem(name) : strings.common.showItem(name)
  return (
    <Button
      aria-label={label}
      className={styles.iconOnly}
      icon={active ? 'eye' : 'eye-off'}
      onClick={onToggle}
      size="small"
      title={label}
      variant="ghost"
    />
  )
}
