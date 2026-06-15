import type { ReactNode } from 'react';
import { Card, Center, Loader, Stack, Text } from '@mantine/core';

/** Spinner ładowania listy — wspólny dla zakładek panelu. */
export const ListLoader = () => (
  <Center py="xl">
    <Loader color="forest.6" />
  </Center>
);

/** Pusta lista — przerywana ramka z komunikatem (i opcjonalną ikoną). */
export const EmptyState = ({ icon, message }: { icon?: ReactNode; message: string }) => (
  <Card withBorder radius="lg" padding="xl" style={{ borderStyle: 'dashed' }}>
    <Stack align="center" gap="xs" c="dimmed">
      {icon}
      <Text ta="center" fz="sm">
        {message}
      </Text>
    </Stack>
  </Card>
);
