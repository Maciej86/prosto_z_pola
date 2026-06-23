import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Combobox, Group, Stack, Text, Textarea, useCombobox } from '@mantine/core';
import { MESSAGE_BODY_MAX } from '../../api/messages';
import type { MentionableOffer } from '../../types/models';

/** Stabilna pusta lista ofert — gdy wzmianki `@` są niepotrzebne (np. odpowiedź do administracji). */
const EMPTY_OFFERS: MentionableOffer[] = [];

/**
 * Wspólne pole pisania z podpowiedziami `@oferta`. Źródło ofert (`offers`) dostarcza konsument:
 * panel użytkownika — oferty rolnika z rozmowy; panel admina — oferty rolnika-odbiorcy (domyślnie
 * `EMPTY_OFFERS`, gdy odbiorcą jest klient lub gdy user pisze do administracji). Wybór wstawia token
 * `[[offer:ID]]`, który po wysłaniu zamienia się na link. Limit treści = `MESSAGE_BODY_MAX`.
 *
 * Logika (stan treści/kursora, Combobox, refy) celowo żyje w komponencie — jest ciasno spleciona
 * z renderem (`Combobox.Target`/`Textarea ref`), więc wydzielenie do hooka łamałoby reguły refów.
 */
export const ChatComposer = ({
  offers = EMPTY_OFFERS,
  sending,
  onSend,
  placeholder,
  sendLabel,
  nudge,
}: {
  offers?: MentionableOffer[];
  sending: boolean;
  onSend: (body: string) => Promise<boolean>;
  placeholder: string;
  sendLabel: string;
  nudge?: string;
}) => {
  const [body, setBody] = useState('');
  const [caret, setCaret] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const pendingCaret = useRef<number | null>(null);
  const combobox = useCombobox();

  useEffect(() => {
    if (pendingCaret.current === null || !textareaRef.current) return;
    const pos = pendingCaret.current;
    pendingCaret.current = null;
    textareaRef.current.focus();
    textareaRef.current.setSelectionRange(pos, pos);
  }, [body]);

  const activeQuery = useMemo(() => {
    const before = body.slice(0, caret);
    const match = before.match(/@([^\s@]*)$/);
    return match ? { query: match[1].toLowerCase(), start: caret - match[0].length, caret } : null;
  }, [body, caret]);

  const suggestions = useMemo(() => {
    if (!activeQuery) return [];
    return offers.filter((o) => o.title.toLowerCase().includes(activeQuery.query)).slice(0, 6);
  }, [offers, activeQuery]);

  const insertMention = (offerId: number) => {
    if (!activeQuery) return;
    const token = `[[offer:${offerId}]] `;
    const next = `${body.slice(0, activeQuery.start)}${token}${body.slice(activeQuery.caret)}`;
    const nextCaret = activeQuery.start + token.length;
    setBody(next);
    setCaret(nextCaret);
    pendingCaret.current = nextCaret;
    combobox.closeDropdown();
  };

  const handleInput = (value: string, nextCaret: number) => {
    setBody(value);
    setCaret(nextCaret);
    if (value.slice(0, nextCaret).match(/@([^\s@]*)$/)) {
      combobox.openDropdown();
    } else {
      combobox.closeDropdown();
    }
  };

  // Wstawienie wzmianki ustawia treść programowo (z pominięciem maxLength) — limit pilnujemy tu.
  const tooLong = body.length > MESSAGE_BODY_MAX;

  const submit = async () => {
    if (tooLong) return;
    if (await onSend(body)) setBody('');
  };

  return (
    <Stack gap={4} p="sm">
      {nudge && (
        <Text size="xs" c="dimmed">
          {nudge}
        </Text>
      )}
      <Group align="flex-end" gap="sm" wrap="nowrap">
        <Combobox
          store={combobox}
          onOptionSubmit={(val) => insertMention(Number(val))}
          width={320}
          position="top-start"
        >
          <Combobox.Target>
            <Textarea
              ref={textareaRef}
              style={{ flex: 1 }}
              autosize
              minRows={1}
              maxRows={6}
              maxLength={MESSAGE_BODY_MAX}
              placeholder={placeholder}
              value={body}
              onChange={(e) => handleInput(e.currentTarget.value, e.currentTarget.selectionStart)}
              onClick={(e) => setCaret(e.currentTarget.selectionStart)}
              onKeyUp={(e) => setCaret(e.currentTarget.selectionStart)}
            />
          </Combobox.Target>
          <Combobox.Dropdown hidden={suggestions.length === 0}>
            <Combobox.Options>
              {suggestions.map((o) => (
                <Combobox.Option key={o.id} value={String(o.id)}>
                  {o.title}
                </Combobox.Option>
              ))}
            </Combobox.Options>
          </Combobox.Dropdown>
        </Combobox>
        <Button
          color="forest.8"
          loading={sending}
          disabled={!body.trim() || tooLong}
          onClick={() => void submit()}
        >
          {sendLabel}
        </Button>
      </Group>
      <Text size="xs" c={tooLong ? 'red' : 'dimmed'} ta="right">
        {body.length}/{MESSAGE_BODY_MAX}
      </Text>
    </Stack>
  );
};
