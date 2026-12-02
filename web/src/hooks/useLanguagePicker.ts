import { useEffect, useId, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent, type MouseEvent } from 'react'
import { matching, type Choice } from '../lib'

type Settings = { choices: Choice[]; value: string; onChange: (code: string) => void }

export const useLanguagePicker = ({ choices, value, onChange }: Settings) => {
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

  const show = () => {
    setQuery('')
    setActive(Math.max(0, choices.findIndex((choice) => choice.code === value)))
    setOpen(true)
  }

  const close = () => {
    setOpen(false)
    setQuery('')
  }

  const choose = (choice: Choice) => {
    onChange(choice.code)
    close()
  }

  const search = (event: ChangeEvent<HTMLInputElement>) => {
    setQuery(event.target.value)
    setActive(0)
    setOpen(true)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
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

  const optionEvents = (choice: Choice, index: number) => {
    return {
      onMouseDown: (event: MouseEvent<HTMLLIElement>) => event.preventDefault(),
      onMouseEnter: () => setActive(index),
      onClick: () => choose(choice),
    }
  }

  return {
    open,
    query,
    active,
    found,
    selected,
    list,
    listId,
    show,
    close,
    search,
    onKeyDown,
    optionEvents,
  }
}
