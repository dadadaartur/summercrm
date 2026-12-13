'use client'

import { useState } from 'react'

export default function StableField({ defaultValue = '', multiline, ...attributes }) {
  const [value, setValue] = useState(defaultValue)
  const Element = multiline ? 'textarea' : 'input'
  return <Element {...attributes} value={value} onChange={event => setValue(event.target.value)} />
}
