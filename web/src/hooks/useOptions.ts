import { useEffect, useMemo, useState, type ChangeEvent } from 'react'
import { fetchOptions, type Options } from '../api'
import { languageChoices, readSetting, savedChoice, writeSetting } from '../lib'

export const useOptions = () => {
  const [options, setOptions] = useState<Options | null>(null)
  const [model, setModel] = useState('')
  const [language, setLanguage] = useState('')
  const [title, setTitle] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    fetchOptions()
      .then((data) => {
        setOptions(data)
        const codes = languageChoices(data.languages).map((choice) => choice.code)
        setModel(savedChoice(readSetting('model'), data.models, data.model))
        setLanguage(savedChoice(readSetting('language'), codes, data.language))
      })
      .catch(() => setNotice('No se puede conectar con el servidor. ¿Está en marcha decameron-web?'))
  }, [])

  const languages = useMemo(() => languageChoices(options?.languages ?? []), [options])

  const changeModel = (event: ChangeEvent<HTMLSelectElement>) => {
    setModel(event.target.value)
    writeSetting('model', event.target.value)
  }

  const chooseLanguage = (code: string) => {
    setLanguage(code)
    writeSetting('language', code)
  }

  const changeTitle = (event: ChangeEvent<HTMLInputElement>) => {
    setTitle(event.target.value)
  }

  return {
    ready: options !== null,
    models: options?.models ?? [],
    languages,
    model,
    changeModel,
    language,
    setLanguage: chooseLanguage,
    title,
    changeTitle,
    notice,
  }
}
