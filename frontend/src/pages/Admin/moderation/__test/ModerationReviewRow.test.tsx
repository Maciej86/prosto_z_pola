import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import { ModerationReviewRow } from '../ModerationReviewRow';
import type { ModerationReview } from '../../../../types/models';

const review: ModerationReview = {
  id: 7, verdict: 'down', comment: 'paskudny komentarz', farmerId: 2, farmName: 'Gospodarstwo X',
  authorId: 3, authorName: 'Jan', isModerated: false, createdAt: new Date().toISOString(),
};

const renderRow = (props: Partial<React.ComponentProps<typeof ModerationReviewRow>> = {}) =>
  render(
    <MantineProvider>
      <ModerationReviewRow review={review} checked={false} busy={false} isLast
        onToggle={() => {}} onHide={() => {}} onRestore={() => {}} onRemove={() => {}} {...props} />
    </MantineProvider>,
  );

describe('ModerationReviewRow', () => {
  it('pokazuje komentarz i checkbox wywołuje onToggle', () => {
    const onToggle = vi.fn();
    renderRow({ onToggle });
    expect(screen.getByText('paskudny komentarz')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox'));
    expect(onToggle).toHaveBeenCalledWith(7);
  });
});
