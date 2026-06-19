import type { ReactNode } from 'react';
import type { MantineColor } from '@mantine/core';
import { Card, Stack, Text } from '@mantine/core';
import classes from './SectionCard.module.css';

/** Nagłówek sekcji (mech, wersaliki). Można nadpisać kolor (`c`) — np. czerwony eyebrow. */
export const SectionLabel = ({ children, c }: { children: ReactNode; c?: MantineColor }) => (
  <Text component="h3" className={classes.sectionLabel} c={c}>
    {children}
  </Text>
);

/**
 * Uniwersalny boks sekcji szczegółów (oferta/wydarzenie): obramowana karta z nagłówkiem
 * i dowolną treścią. Wspólny shell dla boksów „O…", „Gdzie" itp.
 */
export const SectionCard = ({ label, children }: { label: ReactNode; children: ReactNode }) => (
  <Card radius={28} padding="lg" className={classes.sectionCard}>
    <Stack gap="sm">
      <SectionLabel>{label}</SectionLabel>
      {children}
    </Stack>
  </Card>
);
