import { useEffect, useState } from 'react';
import { useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import CharacterCount from '@tiptap/extension-character-count';
import { RichTextEditor } from '@mantine/tiptap';
import { Text } from '@mantine/core';

/**
 * Prosty edytor opisu oferty (Tiptap przez @mantine/tiptap). Pasek: pogrubienie,
 * kursywa, listy. Bez linków/obrazków — backend i tak sanityzuje do białej listy.
 * Komponent kontrolowany: `value` (HTML) + `onChange(html)`.
 *
 * `limit` (opcjonalny) = twardy limit znaków TEKSTU (rozszerzenie CharacterCount).
 * Egzekwowany na pisaniu ORAZ wklejaniu/drag&drop/IME (ProseMirror obcina wstawkę do
 * limitu) — nie da się go ominąć wklejeniem. Gdy podany, pod edytorem pokazujemy licznik.
 * Bez `limit` edytor działa jak dotąd (np. bio w profilu) — bez limitu i licznika.
 */
export const OfferDescriptionEditor = ({
  value,
  onChange,
  limit,
  disabled = false,
}: {
  value: string;
  onChange: (html: string) => void;
  limit?: number;
  disabled?: boolean;
}) => {
  const [count, setCount] = useState(0);

  const editor = useEditor({
    extensions: limit != null ? [StarterKit, CharacterCount.configure({ limit })] : [StarterKit],
    content: value,
    editable: !disabled,
    // Licznik aktualizujemy przy każdej zmianie i od razu po utworzeniu (tryb edycji z treścią).
    onCreate: ({ editor }) => {
      if (limit != null) setCount(editor.storage.characterCount.characters());
    },
    onUpdate: ({ editor }) => {
      onChange(editor.getHTML());
      if (limit != null) setCount(editor.storage.characterCount.characters());
    },
  });

  // TipTap to contentEditable (nie kontrolka formularza) — `fieldset[disabled]` go nie
  // wyłącza, więc sami przełączamy edytowalność, gdy `disabled` zmieni się po montażu.
  useEffect(() => {
    editor?.setEditable(!disabled);
  }, [editor, disabled]);

  return (
    <>
      <RichTextEditor editor={editor}>
        <RichTextEditor.Toolbar sticky stickyOffset={0}>
          <RichTextEditor.ControlsGroup>
            <RichTextEditor.Bold />
            <RichTextEditor.Italic />
          </RichTextEditor.ControlsGroup>
          <RichTextEditor.ControlsGroup>
            <RichTextEditor.BulletList />
            <RichTextEditor.OrderedList />
          </RichTextEditor.ControlsGroup>
        </RichTextEditor.Toolbar>
        <RichTextEditor.Content />
      </RichTextEditor>
      {limit != null && (
        <Text component="div" ta="right" fz="xs" mt={4} c={count >= limit ? 'tomato.7' : 'dimmed'}>
          {count}/{limit}
        </Text>
      )}
    </>
  );
};
