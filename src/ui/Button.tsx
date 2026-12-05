import type { ButtonHTMLAttributes } from 'react'
import { strings } from '../strings'
import styles from './Button.module.css'
import { cx } from './cx'
import { Icon, type IconName } from './ui'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost'
  /** Small buttons sit in list rows. */
  size?: 'regular' | 'small'
  icon?: IconName
}

/** Every button in the app. It is type="button" unless told to submit. */
export function Button({
  className,
  children,
  icon,
  size = 'regular',
  type = 'button',
  variant = 'secondary',
  ...rest
}: ButtonProps) {
  return (
    <button className={cx(styles.button, styles[variant], size === 'small' && styles.small, className)} type={type} {...rest}>
      {icon && <Icon name={icon} size={size === 'small' ? 13 : 15} />}
      {children}
    </button>
  )
}

/** Switches an item between enabled and disabled; the label says which it does. */
export function ActiveToggle({ active, name, onToggle }: { active: boolean; name: string; onToggle: () => void }) {
  return (
    <Button
      aria-label={active ? strings.common.disableItem(name) : strings.common.enableItem(name)}
      onClick={onToggle}
      size="small"
    >
      {active ? strings.common.disable : strings.common.enable}
    </Button>
  )
}
