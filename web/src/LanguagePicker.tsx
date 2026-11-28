import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import { ArrowDown01Icon } from '@hugeicons/core-free-icons'

export type Choice = { code: string; name: string }

type Props = {
  id: string
  choices: Choice[]
  value: string
  disabled: boolean
  onChange: (code: string) => void
}

function simplify(text: string) {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es')
}

function rank(choice: Choice, wanted: string) {
  const name = simplify(choice.name)
  if (choice.code === wanted) return 0
  if (name.startsWith(wanted)) return 1
  if (name.includes(wanted)) return 2
  return 3
}

function matching(choices: Choice[], query: string) {
  const wanted = simplify(query.trim())
  if (!wanted) return choices
  return choices
    .map((choice) => ({ choice, rank: rank(choice, wanted) }))
    .filter((item) => item.rank < 3)
    .sort((a, b) => a.rank - b.rank)
    .map((item) => item.choice)
}

function LanguagePicker({ id, choices, value, disabled, onChange }: Props) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const list = useRef<HTMLUListElement>(null)
  const listId = useId()
  const found = useMemo(() => matching(choices, query), [choices, query])
  const selected = choices.find((choice) => choice.code === value)

  useEffect(() => {
    list.current?.children[active]?.scrollIntoView({ block: 'nearest' })
  }, [active, open])

  function show() {
    setQuery('')
    setActive(Math.max(0, choices.findIndex((choice) => choice.code === value)))
    setOpen(true)
  }

  function close() {
    setOpen(false)
    setQuery('')
  }

  function choose(choice: Choice) {
    onChange(choice.code)
    close()
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!open) {
        show()
        return
      }
      const step = event.key === 'ArrowDown' ? 1 : -1
      setActive((index) => (found.length ? (index + step + found.length) % found.length : 0))
    } else if (event.key === 'Enter' && open) {
      event.preventDefault()
      if (found[active]) choose(found[active])
    } else if (event.key === 'Escape' && open) {
      event.preventDefault()
      close()
    }
  }

  return (
    <div className="picker">
      <input
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && found[active] ? `${listId}-${found[active].code}` : undefined}
        autoComplete="off"
        spellCheck={false}
        disabled={disabled}
        value={open ? query : (selected?.name ?? '')}
        placeholder={selected?.name ?? 'Busca un idioma'}
        onFocus={show}
        onBlur={close}
        onChange={(event) => {
          setQuery(event.target.value)
          setActive(0)
          setOpen(true)
        }}
        onKeyDown={onKeyDown}
      />
      <HugeiconsIcon icon={ArrowDown01Icon} size={20} className="chevron" />
      {open && (
        <ul id={listId} role="listbox" ref={list}>
          {found.map((choice, index) => (
            <li
              key={choice.code}
              id={`${listId}-${choice.code}`}
              role="option"
              aria-selected={index === active}
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActive(index)}
              onClick={() => choose(choice)}
            >
              {choice.name}
            </li>
          ))}
          {found.length === 0 && <li className="empty">Ningún idioma coincide.</li>}
        </ul>
      )}
    </div>
  )
}

export default LanguagePicker
