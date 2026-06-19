import type { ReactNode } from 'react';
import { Text } from '@mantine/core';
import { SectionCard } from '../SectionCard/SectionCard';
import classes from './DescriptionSection.module.css';

/** true, gdy HTML ma realną treść (po zdjęciu znaczników). */
const hasHtml = (s: string | null): boolean => !!s && s.replace(/<[^>]*>/g, '').trim().length > 0;

/**
 * Uniwersalny boks „O…": nagłówek + sanityzowany HTML opisu + dowolna treść dodatkowa
 * (`extra` — np. lista faktów oferty albo program wydarzenia). Znika, gdy nie ma czego pokazać.
 */
export const DescriptionSection = ({
  label,
  html,
  extra,
}: {
  label: ReactNode;
  html: string | null;
  extra?: ReactNode;
}) => {
  const has = hasHtml(html);
  if (!has && !extra) return null;

  return (
    <SectionCard label={label}>
      {has && (
        <Text className={classes.descText} dangerouslySetInnerHTML={{ __html: html as string }} />
      )}
      {extra}
    </SectionCard>
  );
};
