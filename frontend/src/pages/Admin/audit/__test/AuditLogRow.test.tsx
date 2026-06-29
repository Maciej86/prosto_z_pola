import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import '../../../../core/i18n';
import { AuditLogRow } from '../AuditLogRow';
import type { AuditRow } from '../../../../types/models';

const row: AuditRow = {
  id: 1, userId: 5, userEmail: 'jan@x.pl', action: 'broadcast', entityType: 'broadcast',
  entityId: 9, dataBefore: null, dataAfter: { audience: 'all', subject: 'Przerwa' },
  ip: '127.0.0.1', userAgent: 'Chrome', createdAt: new Date().toISOString(),
};

const renderRow = (r: AuditRow = row) =>
  render(<MantineProvider><AuditLogRow row={r} /></MantineProvider>);

describe('AuditLogRow', () => {
  it('pokazuje etykietę akcji i sprawcę', () => {
    renderRow();
    expect(screen.getByText('Ogłoszenie systemowe')).toBeInTheDocument();
    expect(screen.getByText(/jan@x.pl/)).toBeInTheDocument();
  });
  it('rozwinięcie pokazuje JSON data_after', () => {
    renderRow();
    fireEvent.click(screen.getByText('Szczegóły'));
    expect(screen.getByText(/"audience": "all"/)).toBeInTheDocument();
  });
  it('null userEmail → etykieta systemowe', () => {
    renderRow({ ...row, userEmail: null });
    expect(screen.getByText('— (systemowe / konto usunięte)')).toBeInTheDocument();
  });
});
