import type { ReactNode } from 'react';
import { Paper, ScrollArea, Table, Text, Title } from '@mantine/core';

export interface ReportColumn<T> {
  key: string;
  label: string;
  render: (row: T) => ReactNode;
  numeric?: boolean;
}

/** Prosta tabela raportu: tytuł, kolumny, wiersze, tekst przy braku danych. Czysta prezentacja. */
export const ReportTable = <T,>({
  title, hint, columns, rows, rowKey, empty,
}: {
  title: string;
  hint?: string;
  columns: ReportColumn<T>[];
  rows: readonly T[];
  rowKey: (row: T, index: number) => string;
  empty: string;
}) => (
  <Paper withBorder radius="md" p="md">
    <Title order={5}>{title}</Title>
    {hint && <Text c="dimmed" fz="xs" mb="xs">{hint}</Text>}
    {rows.length === 0 ? (
      <Text c="dimmed" fz="sm" mt="xs">{empty}</Text>
    ) : (
      <ScrollArea type="auto">
        <Table striped highlightOnHover verticalSpacing={6} fz="sm" mt="xs">
          <Table.Thead>
            <Table.Tr>
              {columns.map((c) => (
                <Table.Th key={c.key} ta={c.numeric ? 'right' : 'left'}>{c.label}</Table.Th>
              ))}
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {rows.map((row, i) => (
              <Table.Tr key={rowKey(row, i)}>
                {columns.map((c) => (
                  <Table.Td key={c.key} ta={c.numeric ? 'right' : 'left'}>{c.render(row)}</Table.Td>
                ))}
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </ScrollArea>
    )}
  </Paper>
);
