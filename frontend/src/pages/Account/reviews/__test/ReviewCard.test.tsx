import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import '../../../../core/i18n';
import { ReviewCard } from '../ReviewCard';
import type { Review } from '../../../../types/models';

const base: Review = {
  id: 1, verdict: 'up', comment: 'ok', farmerId: 2, farmName: 'Gosp. X',
  authorId: 3, authorName: 'Jan', isModerated: true, createdAt: new Date().toISOString(),
};

const renderCard = (review: Review, perspective: 'aboutMe' | 'byMe') =>
  render(<MantineProvider><ReviewCard review={review} perspective={perspective} /></MantineProvider>);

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
