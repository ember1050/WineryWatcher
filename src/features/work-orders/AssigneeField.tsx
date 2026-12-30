import type { Member } from './orderForm'

/** Who the work is assigned to: a member of a shared winery, or a name typed in the demo. */
export function AssigneeField({
  currentUserId,
  extraName,
  label,
  members,
  name,
  onName,
  onUserId,
  userId,
}: {
  currentUserId?: string
  /** A name already on the order that isn't a member, kept as an option. */
  extraName?: string
  /** What the winery calls the field (#15). */
  label: string
  members?: Member[]
  name: string
  onName: (value: string) => void
  onUserId: (value: string) => void
  userId: string
}) {
  return (
    <label>
      <span>{label}</span>
      {members ? (
        <select onChange={(event) => onUserId(event.target.value)} required value={userId}>
          {extraName && <option value="">{extraName} (not a member)</option>}
          {members.map((member) => (
            <option key={member.userId} value={member.userId}>
              {member.displayName}
              {member.userId === currentUserId ? ' (you)' : ''}
            </option>
          ))}
        </select>
      ) : (
        <input onChange={(event) => onName(event.target.value)} required value={name} />
      )}
    </label>
  )
}
