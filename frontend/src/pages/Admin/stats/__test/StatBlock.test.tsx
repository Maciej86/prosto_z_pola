import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import { StatBlock } from '../StatBlock';

const wrap = (ui: React.ReactNode) => render(<MantineProvider>{ui}</MantineProvider>);

describe('StatBlock', () => {
  it('renderuje tytuł i wszystkie liczby z etykietami', () => {
    wrap(<StatBlock title="Użytkownicy" items={[
      { label: 'Rolnicy', value: 5 },
      { label: 'Klienci', value: 12 },
    ]} />);
    expect(screen.getByText('Użytkownicy')).toBeInTheDocument();
    expect(screen.getByText('Rolnicy')).toBeInTheDocument();
    expect(screen.getByText('5')).toBeInTheDocument();
    expect(screen.getByText('Klienci')).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
  });
});
