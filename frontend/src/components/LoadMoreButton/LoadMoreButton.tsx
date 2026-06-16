import { Center, Loader, UnstyledButton } from '@mantine/core';
import classes from './LoadMoreButton.module.css';

interface LoadMoreButtonProps {
  hasMore: boolean;
  loading: boolean; // = list.loadingMore
  onClick: () => void;
  label: string;
}

/** Przycisk doładowania kolejnej strony listy (paginacja kursorowa). */
export const LoadMoreButton = ({ hasMore, loading, onClick, label }: LoadMoreButtonProps) => {
  if (!hasMore) return null;

  return (
    <Center mt="xl">
      <UnstyledButton
        onClick={onClick}
        disabled={loading}
        className={classes.root}
        aria-label={label}
      >
        <span className={classes.line} aria-hidden />
        <span className={classes.inner}>
          {loading ? (
            <Loader size={14} color="var(--mantine-color-forest-7)" type="dots" />
          ) : (
            <span className={classes.label}>{label}</span>
          )}
        </span>
        <span className={classes.line} aria-hidden />
      </UnstyledButton>
    </Center>
  );
};
