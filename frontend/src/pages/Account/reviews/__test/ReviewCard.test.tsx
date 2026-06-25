import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import '../../../../core/i18n';
import { ReviewCard } from '../ReviewCard';
import type { Review } from '../../../../types/models';

const base: Review = {
  id: 1, verdict: 'up', comment: 'ok', farmerId: 2, farmName: 'Gosp. X',
  authorId: 3, authorName: 'Jan', isModerated: true, createdAt: new Date().toISOString(),
};

const renderCard = (
  review: Review,
  perspective: 'aboutMe' | 'byMe',
  onEdit?: (t: { farmerId: number; farmName: string }) => void,
) => render(<MantineProvider><ReviewCard review={review} perspective={perspective} onEdit={onEdit} /></MantineProvider>);

describe('ReviewCard — baner ukrycia', () => {
  it('pokazuje baner „do poprawy" dla autora gdy isModerated', () => {
    renderCard(base, 'byMe');
    expect(screen.getByText('Ukryta do poprawy')).toBeInTheDocument();
  });
  it('nie pokazuje banera gdy opinia widoczna', () => {
    renderCard({ ...base, isModerated: false }, 'byMe');
    expect(screen.queryByText('Ukryta do poprawy')).toBeNull();
  });
});

describe('ReviewCard — przycisk edycji (byMe)', () => {
  it('renderuje „Edytuj opinię" i klik woła onEdit z {farmerId, farmName}', () => {
    const onEdit = vi.fn();
    renderCard(base, 'byMe', onEdit);
    fireEvent.click(screen.getByText('Edytuj opinię'));
    expect(onEdit).toHaveBeenCalledWith({ farmerId: 2, farmName: 'Gosp. X' });
  });
  it('nie pokazuje przycisku bez onEdit', () => {
    renderCard(base, 'byMe');
    expect(screen.queryByText('Edytuj opinię')).toBeNull();
  });
  it('nie pokazuje przycisku w perspektywie aboutMe', () => {
    renderCard(base, 'aboutMe', vi.fn());
    expect(screen.queryByText('Edytuj opinię')).toBeNull();
  });
});
