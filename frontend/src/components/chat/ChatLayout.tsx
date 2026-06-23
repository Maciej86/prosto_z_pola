import type { ReactNode } from 'react';
import { Box, Center, Loader, Text, Title } from '@mantine/core';
import classes from './Chat.module.css';

/**
 * Wspólna rama modułu wiadomości: nagłówek sekcji + układ dwukolumnowy (lista | szczegóły).
 * Desktop (md+): obie kolumny widoczne. Telefon: `hasSelection` decyduje, czy widać listę,
 * czy wybrany wątek. Sloty `list` i `detail` dostarcza konsument (routing albo stan).
 * `loading` → zamiast obu kolumn pokazujemy pojedynczy loader na środku całego obszaru.
 */
export const ChatLayout = ({
  title,
  lead,
  hasSelection,
  loading = false,
  list,
  detail,
}: {
  title: string;
  lead: string;
  hasSelection: boolean;
  loading?: boolean;
  list: ReactNode;
  detail: ReactNode;
}) => (
  <div className={classes.section}>
    <Box className={classes.sectionHead} visibleFrom={hasSelection ? 'md' : undefined}>
      <Title order={2} c="forest.9">
        {title}
      </Title>
      <Text c="dimmed" mt={4}>
        {lead}
      </Text>
    </Box>

    {loading ? (
      <Center style={{ flex: 1, minHeight: 0 }}>
        <Loader color="forest" />
      </Center>
    ) : (
      <div className={classes.layout}>
        <Box className={classes.layoutList} visibleFrom={hasSelection ? 'md' : undefined}>
          {list}
        </Box>
        <Box className={classes.layoutMain} visibleFrom={hasSelection ? undefined : 'md'}>
          {detail}
        </Box>
      </div>
    )}
  </div>
);
