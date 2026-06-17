import { Outlet, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Box, Text, Title } from '@mantine/core';
import { ConversationsList } from './ConversationsList';
import classes from './Messages.module.css';

/**
 * Ramka modułu wiadomości. Lista czatów renderowana RAZ (`ConversationsList`).
 *
 * Desktop (md+): dwie kolumny — lista po lewej (zawsze widoczna), rozmowa/placeholder
 *   (`<Outlet/>`) po prawej.
 * Telefon: gdy nie wybrano wątku → pełna lista; gdy wybrano (`:id`) → tylko rozmowa.
 *
 * Responsywność oparta na Mantine `visibleFrom`/`hiddenFrom` (SSR-safe), bez JS
 * media-query. Deep-linki działają, bo trasy są zagnieżdżone (index = lista/placeholder,
 * `:id` = rozmowa) i layout czyta `:id` dziecka przez `useParams`.
 */
export const MessagesLayout = () => {
  const { t } = useTranslation();
  const { id } = useParams();
  const hasSelection = Boolean(id);

  return (
    <div className={classes.section}>
      {/* Standardowy nagłówek sekcji (jak Rezerwacje/Opinie). Na telefonie w widoku
          rozmowy chowamy go, żeby oddać całą wysokość ekranu bąbelkom + kompozytorowi. */}
      <Box className={classes.sectionHead} visibleFrom={hasSelection ? 'md' : undefined}>
        <Title order={2} c="forest.9">
          {t('messages.list.title')}
        </Title>
        <Text c="dimmed" mt={4}>
          {t('messages.list.lead')}
        </Text>
      </Box>

      <div className={classes.layout}>
        {/* Lewa kolumna — lista. Desktop: zawsze. Telefon: tylko bez wybranego wątku. */}
        <Box className={classes.layoutList} visibleFrom={hasSelection ? 'md' : undefined}>
          <ConversationsList />
        </Box>

        {/* Prawa kolumna — rozmowa lub placeholder. Desktop: zawsze. Telefon: tylko gdy wybrano. */}
        <Box className={classes.layoutMain} visibleFrom={hasSelection ? undefined : 'md'}>
          <Outlet />
        </Box>
      </div>
    </div>
  );
};
