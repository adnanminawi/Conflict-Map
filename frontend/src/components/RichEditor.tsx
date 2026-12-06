import { useRef, useState } from 'react'
import { EditorContent, useEditor, type Editor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Image from '@tiptap/extension-image'

interface Props {
  initialHtml: string // the text when the form opens (later changes come from typing)
  onChange: (html: string) => void
  dir: 'ltr' | 'rtl' // Arabic articles are written right to left
  onUploadImage: (file: File) => Promise<string> // uploads a picture and gives back its address
}

// The article text editor, like a small Word: bold, headings, lists, quotes, links and pictures.
// Built on TipTap. What it gives back is HTML; the backend keeps only the safe tags of it.
export default function RichEditor({ initialHtml, onChange, dir, onUploadImage }: Props) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] }, // the article title is the big heading: inside, only 2 smaller ones
        code: false,
        codeBlock: false,
        link: { openOnClick: false, autolink: true }, // a click places the cursor, it doesn't leave the page
      }),
      Image.configure({ allowBase64: false }), // pictures only from our uploads, never pasted as huge text
    ],
    content: initialHtml,
    shouldRerenderOnTransaction: true, // the toolbar buttons show what is on (Bold lit while in bold text)
    onUpdate: ({ editor }) => onChange(editor.getHTML()),
  })

  async function addPicture(file: File | undefined) {
    if (!file || !editor) return
    setError('')
    setUploading(true)
    try {
      const url = await onUploadImage(file)
      // The picture + an empty line after it, with the cursor there: typing goes on below the picture
      // (with setImage alone the picture stays selected, and the next key pressed would replace it)
      editor
        .chain()
        .focus()
        .insertContent([{ type: 'image', attrs: { src: url, alt: '' } }, { type: 'paragraph' }])
        .run()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not upload the picture')
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = '' // the same file can be chosen again
    }
  }

  // A link on the selected words. An empty answer removes the link.
  function setLink(editor: Editor) {
    const old = editor.getAttributes('link').href as string | undefined
    const url = window.prompt('Link address (https://…). Leave empty to remove the link.', old ?? 'https://')
    if (url === null) return // Cancel
    if (url.trim() === '' || url.trim() === 'https://') editor.chain().focus().extendMarkRange('link').unsetLink().run()
    else editor.chain().focus().extendMarkRange('link').setLink({ href: url.trim() }).run()
  }

  if (!editor) return null

  // One toolbar button: lit when its style is on where the cursor is
  const button = (label: string, title: string, active: boolean, run: () => void, disabled = false) => (
    <button
      type="button"
      className={active ? 'rte-btn active' : 'rte-btn'}
      title={title}
      aria-label={title}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()} // keep the text selected while clicking
      onClick={run}
    >
      {label}
    </button>
  )

  return (
    <div className="rte">
      <div className="rte-toolbar" role="toolbar" aria-label="Text style">
        {button('B', 'Bold', editor.isActive('bold'), () => editor.chain().focus().toggleBold().run())}
        {button('I', 'Italic', editor.isActive('italic'), () => editor.chain().focus().toggleItalic().run())}
        {button('U', 'Underline', editor.isActive('underline'), () => editor.chain().focus().toggleUnderline().run())}
        <span className="rte-sep" />
        {button('H2', 'Heading', editor.isActive('heading', { level: 2 }), () => editor.chain().focus().toggleHeading({ level: 2 }).run())}
        {button('H3', 'Small heading', editor.isActive('heading', { level: 3 }), () => editor.chain().focus().toggleHeading({ level: 3 }).run())}
        <span className="rte-sep" />
        {button('• List', 'Bullet list', editor.isActive('bulletList'), () => editor.chain().focus().toggleBulletList().run())}
        {button('1. List', 'Numbered list', editor.isActive('orderedList'), () => editor.chain().focus().toggleOrderedList().run())}
        {button('❝ Quote', 'Quote', editor.isActive('blockquote'), () => editor.chain().focus().toggleBlockquote().run())}
        <span className="rte-sep" />
        {button('Link', 'Link', editor.isActive('link'), () => setLink(editor))}
        {button(uploading ? 'Uploading…' : 'Picture', 'Add a picture', false, () => fileRef.current?.click(), uploading)}
        <span className="rte-sep" />
        {button('↶', 'Undo', false, () => editor.chain().focus().undo().run(), !editor.can().undo())}
        {button('↷', 'Redo', false, () => editor.chain().focus().redo().run(), !editor.can().redo())}
      </div>

      {/* dir: Arabic text starts on the right, lists and quotes too */}
      <div className="rte-body" dir={dir}>
        <EditorContent editor={editor} />
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/gif,image/webp"
        hidden
        onChange={(e) => addPicture(e.target.files?.[0])}
      />
      {error && <p className="error">{error}</p>}
    </div>
  )
}