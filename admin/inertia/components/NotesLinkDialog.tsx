import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useCellValue, usePublisher } from '@mdxeditor/gurx'
import { cancelLinkEdit$, linkDialogState$, removeLink$, switchFromPreviewToLinkEdit$, updateLink$ } from '@mdxeditor/editor'
import { safeNotesLink } from '~/lib/notes-links'

const isInternalNote = (url: string) => /^https:\/\/nomad-note\.invalid\/[\da-f-]{36}$/i.test(url)

/** Use the editor's link commands with a viewport-safe native dialog. */
export default function NotesLinkDialog() {
  const state = useCellValue(linkDialogState$)
  const update = usePublisher(updateLink$)
  const cancel = usePublisher(cancelLinkEdit$)
  const edit = usePublisher(switchFromPreviewToLinkEdit$)
  const remove = usePublisher(removeLink$)
  const setState = usePublisher(linkDialogState$)
  const dialog = useRef<HTMLDialogElement>(null)
  const [url, setUrl] = useState('')
  const [text, setText] = useState('')
  const [title, setTitle] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (state.type === 'edit') {
      setUrl(state.url); setText(state.text); setTitle(state.title); setError('')
    }
    const el = dialog.current
    if (state.type !== 'inactive' && !(state.type === 'preview' && isInternalNote(state.url)) && el && !el.open) el.showModal()
  }, [state])

  // Internal links are opened by the Notes workspace click handler.
  if (state.type === 'inactive' || (state.type === 'preview' && isInternalNote(state.url))) return null
  const close = () => {
    if (state.type === 'edit') cancel()
    else setState({ type: 'inactive' })
  }
  return createPortal(<dialog ref={dialog} className="notes-link-dialog" aria-label={state.type === 'edit' ? 'Edit link' : 'Link details'}
    onCancel={(event) => { event.preventDefault(); close() }}>
    {state.type === 'edit' ? <form onSubmit={(event) => {
      event.preventDefault()
      const value = url.trim()
      if (value && !safeNotesLink(value)) { setError('Use an HTTP, HTTPS, mailto or internal note address.'); return }
      update({ url: value, text: state.withAnchorText ? text : undefined, title })
      setState({ type: 'inactive' })
    }}>
      <h2>Edit link</h2>
      <label>URL<input autoFocus name="url" value={url} onChange={(event) => { setUrl(event.target.value); setError('') }} /></label>
      {state.withAnchorText && <label>Anchor text<input name="text" value={text} onChange={(event) => setText(event.target.value)} /></label>}
      <label>Link title<input name="title" value={title} onChange={(event) => setTitle(event.target.value)} /></label>
      {error && <p role="alert">{error}</p>}
      <div className="notes-link-actions"><button type="button" onClick={close}>Cancel</button><button type="submit" aria-label="Set URL">Save</button></div>
    </form> : <div>
      <h2>Link details</h2>
      {safeNotesLink(state.url) ? <a href={state.url} target="_blank" rel="noopener noreferrer">{state.url}</a> : <p>Blocked address</p>}
      <div className="notes-link-actions">
        <button type="button" aria-label="Edit link URL" onClick={() => { dialog.current?.close(); edit() }}>Edit</button>
        <button type="button" aria-label="Remove link" onClick={() => { remove(); setState({ type: 'inactive' }) }}>Remove</button>
        <button type="button" onClick={close}>Close</button>
      </div>
    </div>}
  </dialog>, document.body)
}
