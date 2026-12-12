import { useId, useState, type InputHTMLAttributes } from 'react'
import { strings } from '../strings'
import { Button } from './Button'
import { cx } from './cx'
import { Input } from './Input'
import styles from './PasswordInput.module.css'
import { Icon } from './ui'

export interface PasswordRule {
  text: string
  met: boolean
}

/**
 * A password box with an eye that shows what's typed: open while it shows,
 * struck through while hidden, as the eye means elsewhere. Given rules, it
 * lists them underneath and ticks each as it's met. `label` names the box,
 * in the same words as its visible label, so the eye and the rules, which
 * sit inside that label too, aren't read out as part of its name.
 */
export function PasswordInput({
  className,
  label,
  rules,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { label: string; rules?: PasswordRule[] }) {
  const [shown, setShown] = useState(false)
  const rulesId = useId()
  const p = strings.common.password
  const toggle = shown ? p.hide : p.show
  return (
    <>
      <div className={styles.box}>
        <Input
          {...rest}
          aria-describedby={rules ? rulesId : undefined}
          aria-label={label}
          className={cx(styles.input, className)}
          type={shown ? 'text' : 'password'}
        />
        <Button
          aria-label={toggle}
          className={styles.toggle}
          icon={shown ? 'eye' : 'eye-off'}
          onClick={() => setShown((current) => !current)}
          // Keeps the caret, and a phone's keyboard, in the box.
          onMouseDown={(event) => event.preventDefault()}
          size="small"
          title={toggle}
          variant="ghost"
        />
      </div>
      {rules && (
        <div aria-live="polite" className={styles.rules} id={rulesId}>
          {rules.map((rule) => (
            <span className={cx(styles.rule, rule.met && styles.met)} key={rule.text}>
              <span aria-label={rule.met ? p.met : p.unmet} className={cx(styles.mark, !rule.met && styles.pending)} role="img">
                {rule.met && <Icon name="check" size={13} strokeWidth={2.4} />}
              </span>
              {rule.text}
            </span>
          ))}
        </div>
      )}
    </>
  )
}
