import { HugeiconsIcon } from '@hugeicons/react'
import { ArrowDown01Icon } from '@hugeicons/core-free-icons'
import { useLanguagePicker } from '../../hooks'
import type { Choice } from '../../lib'
import './LanguagePicker.css'

type Props = {
  id: string
  choices: Choice[]
  value: string
  disabled: boolean
  onChange: (code: string) => void
}

export const LanguagePicker = ({ id, choices, value, disabled, onChange }: Props) => {
  const picker = useLanguagePicker({ choices, value, onChange })
  const activeChoice = picker.open ? picker.found[picker.active] : undefined

  return (
    <div className="picker">
      <input
        id={id}
        role="combobox"
        aria-expanded={picker.open}
        aria-controls={picker.listId}
        aria-autocomplete="list"
        aria-activedescendant={activeChoice ? `${picker.listId}-${activeChoice.code}` : undefined}
        autoComplete="off"
        spellCheck={false}
        disabled={disabled}
        value={picker.open ? picker.query : (picker.selected?.name ?? '')}
        placeholder={picker.selected?.name ?? 'Busca un idioma'}
        onFocus={picker.show}
        onBlur={picker.close}
        onChange={picker.search}
        onKeyDown={picker.onKeyDown}
      />
      <HugeiconsIcon icon={ArrowDown01Icon} size={20} className="chevron" />
      {picker.open && (
        <ul id={picker.listId} role="listbox" ref={picker.list}>
          {picker.found.map((choice, index) => (
            <li
              key={choice.code}
              id={`${picker.listId}-${choice.code}`}
              role="option"
              aria-selected={index === picker.active}
              {...picker.optionEvents(choice, index)}
            >
              {choice.name}
            </li>
          ))}
          {picker.found.length === 0 && <li className="empty">Ningún idioma coincide.</li>}
        </ul>
      )}
    </div>
  )
}
