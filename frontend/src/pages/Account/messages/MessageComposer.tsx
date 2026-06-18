import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Combobox, Group, Stack, Text, Textarea, useCombobox } from '@mantine/core';
import { useOfferMentions } from './useOfferMentions';
import { MESSAGE_BODY_MAX } from '../../../api/messages';

/**
 * Pole pisania z podpowiedziami `@`. Po wpisaniu „@" filtrujemy oferty rolnika; wybór
 * wstawia token [[offer:ID]] w miejscu „@frazy". Token w wysłanej wiadomości zamienia się
 * na link (parser wzmianek). Wzmianki działają tylko z panelu (tu).
 */
export const MessageComposer = ({
  conversationId,
  sending,
  onSend,
}: {
  conversationId: number;
  sending: boolean;
  onSend: (body: string) => Promise<boolean>;
}) => {
  const { t } = useTranslation();
  const offers = useOfferMentions(conversationId);
  const [body, setBody] = useState('');
  // Pozycja kursora trzymana w stanie — czytamy ją w handlerach (nie z refa w renderze).
  const [caret, setCaret] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  // Po programowym wstawieniu wzmianki musimy przesunąć kursor w realnym <textarea> (sam stan
  // `caret` go nie rusza). Zapamiętujemy docelową pozycję i ustawiamy ją po przerysowaniu.
  const pendingCaret = useRef<number | null>(null);
  const combobox = useCombobox();

  useEffect(() => {
    if (pendingCaret.current === null || !textareaRef.current) return;
    const pos = pendingCaret.current;
    pendingCaret.current = null;
    textareaRef.current.focus();
    textareaRef.current.setSelectionRange(pos, pos);
  }, [body]);

  // Wykrywa aktywne „@fraza" tuż przed kursorem (tylko gdy nie ma spacji po @).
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
    pendingCaret.current = nextCaret; // przesuń realny kursor po przerysowaniu (efekt na [body])
    combobox.closeDropdown();
  };

  // Aktualizuje treść i pozycję kursora; otwiera/zamyka listę zależnie od aktywnego „@".
  const handleInput = (value: string, nextCaret: number) => {
    setBody(value);
    setCaret(nextCaret);
    if (value.slice(0, nextCaret).match(/@([^\s@]*)$/)) {
      combobox.openDropdown();
    } else {
      combobox.closeDropdown();
    }
  };

  // Wstawienie wzmianki `@` ustawia treść programowo (z pominięciem maxLength), więc może
  // przekroczyć limit — pilnujemy tego osobno: blokujemy wysyłkę i sygnalizujemy licznikiem.
  const tooLong = body.length > MESSAGE_BODY_MAX;

  const submit = async () => {
    if (tooLong) return;
    const okSent = await onSend(body);
    if (okSent) setBody('');
  };

  return (
    <Stack gap={4} p="sm">
      {/* Nudge RODO: zniechęcamy do podawania danych kontaktowych w wolnym tekście. */}
      <Text size="xs" c="dimmed">
        {t('messages.thread.nudge')}
      </Text>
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
              placeholder={t('messages.thread.placeholder')}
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
          {t('messages.thread.send')}
        </Button>
      </Group>
      <Text size="xs" c={tooLong ? 'red' : 'dimmed'} ta="right">
        {body.length}/{MESSAGE_BODY_MAX}
      </Text>
    </Stack>
  );
};
