import { HugeiconsIcon } from '@hugeicons/react'
import { AlertCircleIcon } from '@hugeicons/core-free-icons'
import './Notice.css'

export const Notice = ({ message }: { message: string }) => {
  return (
    <p className="notice">
      <HugeiconsIcon icon={AlertCircleIcon} size={20} />
      <span>{message}</span>
    </p>
  )
}
