import { useEffect, useMemo, useState, type ChangeEvent } from 'react'
import { fetchOptions, type Options } from '../api'
import { languageChoices } from '../lib'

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
        setModel(data.model)
        setLanguage(data.language)
      })
      .catch(() => setNotice('No se puede conectar con el servidor. ¿Está en marcha decameron-web?'))
  }, [])

  const languages = useMemo(() => languageChoices(options?.languages ?? []), [options])

  const changeModel = (event: ChangeEvent<HTMLSelectElement>) => {
    setModel(event.target.value)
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
    setLanguage,
    title,
    changeTitle,
    notice,
  }
}
