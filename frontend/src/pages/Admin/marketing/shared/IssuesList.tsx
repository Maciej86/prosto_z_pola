import { Badge, Group, Stack, Text } from '@mantine/core';
import { CircleAlert, TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { ComplianceIssue } from '../../../../types/models';

/** Uwagi kontroli zgodności: czerwone blokują akceptację, żółte są do sprawdzenia. */
export const IssuesList = ({ issues }: { issues: ComplianceIssue[] }) => {
  const { t } = useTranslation();
  if (issues.length === 0) {
    return <Text fz="xs" c="forest.7">{t('admin.marketing.issues.none')}</Text>;
  }
  return (
    <Stack gap={4}>
      {issues.map((i) => (
        <Group key={`${i.code}-${i.match ?? ''}`} gap={6} wrap="nowrap" align="flex-start">
          {i.severity === 'block'
            ? <CircleAlert size={16} color="var(--mantine-color-red-7)" aria-hidden />
            : <TriangleAlert size={16} color="var(--mantine-color-yellow-8)" aria-hidden />}
          <Text fz="xs">
            {t(`admin.marketing.issues.${i.code}` as never, { defaultValue: i.code })}
            {i.match && <Badge ml={6} size="xs" variant="light" color={i.severity === 'block' ? 'red' : 'yellow'}>{i.match}</Badge>}
          </Text>
        </Group>
      ))}
    </Stack>
  );
};
