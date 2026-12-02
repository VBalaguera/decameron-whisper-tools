import type { ChangeEvent } from 'react'
import type { Choice } from '../../lib'
import { LanguagePicker } from './LanguagePicker'
import './SettingsFields.css'

type Props = {
  ready: boolean
  disabled: boolean
  models: string[]
  model: string
  onModelChange: (event: ChangeEvent<HTMLSelectElement>) => void
  languages: Choice[]
  language: string
  onLanguageChange: (language: string) => void
  showTitle: boolean
  title: string
  titlePlaceholder: string
  onTitleChange: (event: ChangeEvent<HTMLInputElement>) => void
}

export const SettingsFields = ({
  ready,
  disabled,
  models,
  model,
  onModelChange,
  languages,
  language,
  onLanguageChange,
  showTitle,
  title,
  titlePlaceholder,
  onTitleChange,
}: Props) => {
  return (
    <>
      <label>
        Modelo
        <select value={model} disabled={disabled || !ready} onChange={onModelChange}>
          {models.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </label>

      <div className="field">
        <label htmlFor="language">Idioma</label>
        <LanguagePicker
          id="language"
          choices={languages}
          value={language}
          disabled={disabled || !ready}
          onChange={onLanguageChange}
        />
      </div>

      {showTitle && (
        <label>
          Título
          <input
            value={title}
            disabled={disabled}
            placeholder={titlePlaceholder}
            onChange={onTitleChange}
          />
        </label>
      )}
    </>
  )
}
